import {
  SITE, UA, REDIRECT_HOSTS, CORE_FEEDS, AGGREGATORS, CORE_NAMES,
  CYCLE_MS, LOCK_MS, MAX_SCAN, MAX_LIVE_PER_SOURCE, MAX_SNAPSHOT,
  SNAPSHOT_CAP_CORE, SNAPSHOT_CAP_SMALL, SNAPSHOT_CAP_AGG, TICK_COMPANIES,
  atsUrl, parseAts, countAtsRaw, extractSlimJobs, extractRssItems,
  jobsFromRemotive, jobsFromRemoteOK, jobsFromWwrItems, jobsFromHimalayasItems,
  jobsFromJobicy, jobsFromHnComments, capNewest, sortNewest, dedupeJobs,
  mergeArchive, formatEt, isoDate, companySlug, DEPT_SLUGS, daysFrom,
  slimSnapshotJob,
} from "./board.js";
import {
  renderCompaniesIndex, renderCompanyPage, renderRolesIndex, renderRolePage,
  renderJobPage, renderSourcesPage, buildSitemap,
} from "./pages.js";
import {
  renderGuidesIndex, renderEntryLevelPage, renderInternshipsPage, renderEquityGuide,
  renderIndustriesHub, renderAiEngineersPage, renderRemoteFintechPage,
  renderSalesPayPage, renderPmPage, renderFundingHub, renderRaisedThisMonth,
  renderNewlyFundedHiring, renderMajorVcPage, renderEmergingPage,
} from "./content.js";
import { renderBlogIndex, renderBlogPost } from "./blog.js";
import { renderLocationsHub, renderLocationPage, renderLocationRolePage } from "./locations.js";
import { similarJobs } from "./filters.js";
import { handleAlerts, runAlerts, buildAlertFeed, injectHomeLink, enabled as alertsEnabled, ALERT_CRON } from "./alerts.js";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=120" };
const HTML_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=120" };
const XML_HEADERS = { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300" };

async function fetchText(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json, application/rss+xml, text/xml, */*" } });
  if (!res.ok) throw new Error("http " + res.status);
  return { status: res.status, text: await res.text() };
}

async function kvJson(env, key, fallback) {
  const v = await env.BOARD.get(key, "json");
  return v == null ? fallback : v;
}

async function kvPut(env, key, value) {
  const body = typeof value === "string" ? value : JSON.stringify(value);
  let last;
  for (let i = 0; i < 4; i++) {
    try {
      await env.BOARD.put(key, body);
      return;
    } catch (err) {
      last = err;
      const msg = String(err && err.message || err);
      if (!msg.includes("429") && !/too many requests/i.test(msg)) throw err;
      await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
    }
  }
  throw last;
}

async function getMeta(env) {
  return await kvJson(env, "meta", {
    queue: [],
    lastCycleAt: 0,
    lastAggAt: {},
    lockUntil: 0,
    lastOkAt: 0,
    discovered: [],
    lastHnStoryId: "",
    hnPage: 0,
    parse: null,
  });
}

async function enqueueCycle(env, meta) {
  const q = [];
  q.push({ kind: "hn-story" });
  for (const f of CORE_FEEDS) q.push({ kind: "ats", type: f.type, token: f.token, company: f.company, core: true });
  for (const a of AGGREGATORS) {
    if (a.id === "hn") continue;
    q.push({ kind: "agg", id: a.id });
  }
  const extras = (meta.discovered || []).slice(0, 80);
  let i = meta.discoverCursor || 0;
  const take = extras.slice(i, i + 12).concat(i + 12 > extras.length ? extras.slice(0, Math.max(0, 12 - (extras.length - i))) : []);
  meta.discoverCursor = extras.length ? (i + 12) % extras.length : 0;
  for (const b of take) {
    if (CORE_FEEDS.some((c) => c.type === b.type && c.token === b.token)) continue;
    q.push({ kind: "ats", type: b.type, token: b.token, company: b.company || b.token, core: false });
  }
  const reg = await getRegistry(env);
  const extras2 = (reg.companies || []).filter((c) => !CORE_FEEDS.some((f) => f.type === c.type && f.token === c.token));
  const byBatch = new Map();
  for (const c of extras2) {
    const id = Number.isInteger(c.batchId) ? c.batchId : 0;
    if (!byBatch.has(id)) byBatch.set(id, []);
    byBatch.get(id).push(c);
  }
  for (const [id, members] of byBatch) {
    for (let i = 0; i < members.length; i += TICK_COMPANIES) {
      q.push({ kind: "reg", batchId: id, start: i, n: TICK_COMPANIES });
    }
  }
  meta.queue = q;
  meta.lastCycleAt = Date.now();
  meta.parse = null;
}

async function processOne(env) {
  const meta = await getMeta(env);
  const now = Date.now();
  if (meta.lockUntil && meta.lockUntil > now) return { ok: true, skipped: "lock" };
  meta.lockUntil = now + LOCK_MS;
  await kvPut(env, "meta", meta);

  try {
    if (meta.parse) {
      const r = await continueParse(env, meta);
      meta.lockUntil = 0;
      await kvPut(env, "meta", meta);
      return r;
    }
    if (!meta.queue.length) {
      if (!meta.lastCycleAt || now - meta.lastCycleAt >= CYCLE_MS) await enqueueCycle(env, meta);
      else {
        meta.lockUntil = 0;
        await kvPut(env, "meta", meta);
        return { ok: true, skipped: "fresh" };
      }
    }
    const job = meta.queue.shift();
    const result = await runUnit(env, meta, job);
    meta.lockUntil = 0;
    if (!meta.queue.length && !meta.parse) {
      await rebuildSnapshot(env, { cycleComplete: true });
    }
    await kvPut(env, "meta", meta);
    return result;
  } catch (err) {
    meta.lockUntil = 0;
    meta.lastError = String(err && err.message || err).slice(0, 200);
    await kvPut(env, "meta", meta);
    return { ok: false, error: meta.lastError };
  }
}

async function runUnit(env, meta, unit) {
  if (unit.kind === "ats") return await runAts(env, meta, unit);
  if (unit.kind === "agg") return await runAgg(env, meta, unit.id);
  if (unit.kind === "hn-story") return await runHnStory(env, meta);
  if (unit.kind === "hn-page") return await runHnPage(env, meta, unit);
  if (unit.kind === "rebuild") {
    const r = await rebuildSnapshot(env, { manual: true });
    return { ok: true, rebuilt: true, ...r };
  }
  if (unit.kind === "reg") return await runRegBatch(env, unit);
  return { ok: false, error: "unknown unit" };
}

async function runAts(env, meta, unit) {
  const url = atsUrl(unit.type, unit.token);
  const { text } = await fetchText(url);
  if ((unit.type === "ashby" || unit.type === "greenhouse") && text.length > 200000) {
    await env.BOARD.put("raw:" + unit.company, text, { expirationTtl: 3600 });
    meta.parse = { kind: "ats-json", type: unit.type, company: unit.company, token: unit.token, offset: 0, acc: [] };
    return { ok: true, queuedParse: unit.company, bytes: text.length };
  }
  let data;
  try { data = JSON.parse(text); } catch (e) {
    return { ok: false, company: unit.company, error: "invalid json" };
  }
  const jobs = parseAts(unit.type, unit.company, data);
  if (unit.core === false && !jobs.length && !countAtsRaw(unit.type, data)) {
    return { ok: false, company: unit.company, error: "empty or invalid board" };
  }
  await commitSource(env, sourceKey("ats", unit.company), unit.company, jobs, { type: unit.type, token: unit.token, raw: countAtsRaw(unit.type, data), ok: true });
  return { ok: true, company: unit.company, jobs: jobs.length };
}

async function continueParse(env, meta) {
  const p = meta.parse;
  if (p.kind === "ats-json") {
    const raw = await env.BOARD.get("raw:" + p.company);
    if (!raw) { meta.parse = null; return { ok: false, error: "missing raw" }; }
    const slice = extractSlimJobs(raw, p.offset, MAX_SCAN);
    const parsed = parseAts(p.type, p.company, { jobs: slice.jobs });
    p.acc = (p.acc || []).concat(parsed);
    p.offset = slice.nextOffset;
    if (slice.done) {
      const jobs = dedupeJobs(p.acc);
      await commitSource(env, sourceKey("ats", p.company), p.company, jobs, { type: p.type, token: p.token, raw: p.acc.length, ok: true });
      meta.parse = null;
      await env.BOARD.delete("raw:" + p.company);
      return { ok: true, company: p.company, jobs: jobs.length, done: true };
    }
    return { ok: true, company: p.company, progress: p.offset, acc: p.acc.length };
  }
  if (p.kind === "rss") {
    const raw = await env.BOARD.get("raw:" + p.id);
    if (!raw) { meta.parse = null; return { ok: false, error: "missing raw rss" }; }
    const slice = extractRssItems(raw, p.offset, MAX_SCAN);
    const mapped = p.id === "wwr" ? jobsFromWwrItems(slice.items) : jobsFromHimalayasItems(slice.items);
    p.acc = (p.acc || []).concat(mapped);
    p.offset = slice.nextOffset;
    if (slice.done) {
      const jobs = dedupeJobs(p.acc);
      const label = p.id === "wwr" ? "We Work Remotely" : "Himalayas";
      await commitSource(env, p.id, label, jobs, { type: "rss", ok: true, raw: (p.acc || []).length });
      meta.parse = null;
      await env.BOARD.delete("raw:" + p.id);
      return { ok: true, source: p.id, jobs: jobs.length, done: true };
    }
    return { ok: true, source: p.id, progress: p.offset, acc: p.acc.length };
  }
  meta.parse = null;
  return { ok: false, error: "unknown parse" };
}

function sourceKey(kind, name) {
  return (kind + ":" + name).slice(0, 200);
}

function aggBucketName(id) {
  const map = { remotive: "Remotive", remoteok: "Remote OK", wwr: "We Work Remotely", himalayas: "Himalayas", jobicy: "Jobicy", hn: "Hacker News" };
  return map[id] || id;
}

async function runAgg(env, meta, id) {
  const spec = AGGREGATORS.find((a) => a.id === id);
  const last = (meta.lastAggAt || {})[id] || 0;
  if (spec && Date.now() - last < spec.minIntervalMs) return { ok: true, skipped: "interval", id };
  if (id === "remotive") {
    const { text } = await fetchText("https://remotive.com/api/remote-jobs");
    const data = JSON.parse(text);
    const jobs = jobsFromRemotive(data);
    await commitSource(env, "remotive", "Remotive", jobs, { type: "api", ok: true, raw: (data.jobs || []).length });
    meta.lastAggAt = meta.lastAggAt || {}; meta.lastAggAt[id] = Date.now();
    return { ok: true, source: id, jobs: jobs.length };
  }
  if (id === "remoteok") {
    const { text } = await fetchText("https://remoteok.com/api");
    const data = JSON.parse(text);
    const jobs = jobsFromRemoteOK(data);
    await commitSource(env, "remoteok", "Remote OK", jobs, { type: "api", ok: true, raw: Array.isArray(data) ? Math.max(0, data.length - 1) : 0 });
    meta.lastAggAt = meta.lastAggAt || {}; meta.lastAggAt[id] = Date.now();
    return { ok: true, source: id, jobs: jobs.length };
  }
  if (id === "jobicy") {
    const { text } = await fetchText("https://jobicy.com/api/v2/remote-jobs?count=50");
    const data = JSON.parse(text);
    const jobs = jobsFromJobicy(data);
    await commitSource(env, "jobicy", "Jobicy", jobs, { type: "api", ok: true, raw: data.jobCount || (data.jobs || []).length });
    meta.lastAggAt = meta.lastAggAt || {}; meta.lastAggAt[id] = Date.now();
    return { ok: true, source: id, jobs: jobs.length };
  }
  if (id === "wwr" || id === "himalayas") {
    const url = id === "wwr" ? "https://weworkremotely.com/remote-jobs.rss" : "https://himalayas.app/jobs/rss";
    const { text } = await fetchText(url);
    await env.BOARD.put("raw:" + id, text, { expirationTtl: 3600 });
    meta.parse = { kind: "rss", id, offset: 0, acc: [] };
    meta.lastAggAt = meta.lastAggAt || {}; meta.lastAggAt[id] = Date.now();
    return { ok: true, queuedParse: id, bytes: text.length };
  }
  return { ok: false, error: "unknown agg" };
}

async function runHnStory(env, meta) {
  const { text } = await fetchText("https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=8");
  const data = JSON.parse(text);
  const story = (data.hits || []).find((h) => /Ask HN: Who is hiring\?/i.test(h.title || "") && !/want to be hired|freelancer/i.test(h.title || ""));
  if (!story) return { ok: false, error: "no hn thread" };
  meta.lastHnStoryId = story.objectID;
  meta.queue.unshift({ kind: "hn-page", storyId: story.objectID, page: 0 });
  return { ok: true, story: story.title, id: story.objectID };
}

async function runHnPage(env, meta, unit) {
  const page = unit.page || 0;
  const { text } = await fetchText(`https://hn.algolia.com/api/v1/search_by_date?tags=comment,story_${unit.storyId}&hitsPerPage=100&page=${page}`);
  const data = JSON.parse(text);
  const { jobs, tokens } = jobsFromHnComments(data.hits || []);
  const prev = await kvJson(env, "live:Hacker News", { jobs: [] });
  const acc = dedupeJobs((page === 0 ? [] : prev.jobs || []).concat(jobs));
  const nbPages = (data.nbPages || 1);
  if (page + 1 < Math.min(nbPages, 6)) {
    // Keep accumulating; write only at the last page so we don't mark earlier comments closed mid-thread.
    await kvPut(env, "live:Hacker News", { jobs: acc, partial: true, page });
    meta.queue.unshift({ kind: "hn-page", storyId: unit.storyId, page: page + 1 });
  } else {
    await commitSource(env, "hn", "Hacker News", acc, { type: "api", ok: true, raw: acc.length });
  }
  const known = new Set((meta.discovered || []).map((b) => b.type + ":" + b.token));
  for (const t of tokens) {
    const k = t.type + ":" + t.token;
    if (known.has(k)) continue;
    if (CORE_FEEDS.some((c) => c.type === t.type && c.token === t.token)) continue;
    known.add(k);
    meta.discovered = meta.discovered || [];
    meta.discovered.push({ type: t.type, token: t.token, company: t.token, from: "hn", addedAt: isoDate() });
  }
  if (meta.discovered.length > 120) meta.discovered = meta.discovered.slice(-120);
  return { ok: true, source: "hn", page, jobs: jobs.length, tokens: tokens.length, discovered: meta.discovered.length };
}


async function getRegistry(env) {
  const kv = await kvJson(env, "registry", null);
  if (kv && Array.isArray(kv.companies) && kv.companies.length) return kv;
  return { companies: [] };
}

function packKey(batchId) {
  return "jobs:b" + String(batchId);
}

function snapshotCap(name, type) {
  if (CORE_NAMES.has(name)) return SNAPSHOT_CAP_CORE;
  if (type === "api" || type === "rss" || name === "Hacker News" || name === "Remotive" || name === "Remote OK" || name === "We Work Remotely" || name === "Himalayas" || name === "Jobicy") return SNAPSHOT_CAP_AGG;
  return SNAPSHOT_CAP_SMALL;
}

async function commitCompanyToPack(env, key, slug, companyName, jobs, info) {
  const nowIso = isoDate();
  const live = capNewest(dedupeJobs(jobs), key === "jobs:agg" ? MAX_LIVE_PER_SOURCE : 200);
  const pack = await kvJson(env, key, { companies: {} });
  pack.companies = pack.companies || {};
  const prev = (pack.companies[slug] && pack.companies[slug].jobs) || [];
  const merged = mergeArchive(prev, live, nowIso);
  pack.companies[slug] = { name: companyName, jobs: merged, info: info || {}, updatedAt: nowIso };
  pack.updatedAt = nowIso;
  await kvPut(env, key, pack);
  return { live: live.length, archive: merged.length, updatedAt: nowIso };
}

async function runRegBatch(env, unit) {
  const reg = await getRegistry(env);
  const extras = (reg.companies || []).filter((c) => !CORE_FEEDS.some((f) => f.type === c.type && f.token === c.token));
  const members = extras.filter((c) => (Number.isInteger(c.batchId) ? c.batchId : 0) === unit.batchId);
  const slice = members.slice(unit.start || 0, (unit.start || 0) + (unit.n || TICK_COMPANIES));
  const key = packKey(unit.batchId);
  const pack = await kvJson(env, key, { companies: {} });
  pack.companies = pack.companies || {};
  const nowIso = isoDate();
  let ok = 0, fail = 0, jobsN = 0;
  for (const c of slice) {
    const url = atsUrl(c.type, c.token);
    if (!url) { fail++; continue; }
    try {
      const { text } = await fetchText(url);
      let data;
      try { data = JSON.parse(text); } catch (e) { fail++; continue; }
      const jobs = parseAts(c.type, c.name, data);
      const raw = countAtsRaw(c.type, data);
      if (!jobs.length && !raw) { fail++; continue; }
      const live = capNewest(dedupeJobs(jobs), 200);
      const slug = c.slug || companySlug(c.name);
      const prev = (pack.companies[slug] && pack.companies[slug].jobs) || [];
      const merged = mergeArchive(prev, live, nowIso);
      pack.companies[slug] = { name: c.name, jobs: merged, info: { type: c.type, token: c.token, raw, ok: true }, updatedAt: nowIso, stage: c.stage || null };
      ok++; jobsN += live.length;
    } catch (err) {
      fail++;
    }
  }
  pack.updatedAt = nowIso;
  await kvPut(env, key, pack);
  return { ok: true, batchId: unit.batchId, companies: slice.length, saved: ok, failed: fail, jobs: jobsN };
}

async function commitSource(env, key, bucketName, jobs, info) {
  const nowIso = isoDate();
  const slug = companySlug(bucketName);
  const packName = !key.startsWith("ats:") ? "jobs:agg"
    : (CORE_NAMES.has(bucketName) ? "jobs:core" : "jobs:b0");
  const live = capNewest(dedupeJobs(jobs), key.startsWith("ats:") ? 200 : MAX_LIVE_PER_SOURCE);
  const pack = await kvJson(env, packName, { companies: {} });
  pack.companies = pack.companies || {};
  const prev = (pack.companies[slug] && pack.companies[slug].jobs) || [];
  const merged = mergeArchive(prev, live, nowIso);
  pack.companies[slug] = { name: bucketName, jobs: merged, info: info || {}, updatedAt: nowIso };
  pack.updatedAt = nowIso;
  await kvPut(env, packName, pack);
  const status = await kvJson(env, "status", {});
  status[bucketName] = { ok: !!info.ok, updatedAt: nowIso, live: live.length, archive: merged.length, raw: info.raw || live.length, type: info.type || "", error: info.error || "", pack: packName };
  await kvPut(env, "status", status);
  // Snapshot is rebuilt at the end of a cycle, not after every source (KV write budget).
}


async function listPackKeys(env) {
  const keys = ["jobs:core", "jobs:agg"];
  const reg = await getRegistry(env);
  let maxB = 0;
  for (const c of reg.companies || []) {
    if (Number.isInteger(c.batchId) && c.batchId > maxB) maxB = c.batchId;
  }
  for (let i = 0; i <= maxB; i++) keys.push(packKey(i));
  return keys;
}

async function loadAllPacks(env) {
  const keys = await listPackKeys(env);
  const packs = [];
  for (const key of keys) {
    const pack = await kvJson(env, key, null);
    if (pack && pack.companies) packs.push({ key, pack });
  }
  // Migration fallback: leftover per-company archive keys from earlier deploys.
  if (!packs.length) {
    const status = await kvJson(env, "status", {});
    for (const bucket of Object.keys(status)) {
      const arch = await kvJson(env, "archive:" + bucket, []);
      if (!arch || !arch.length) continue;
      packs.push({ key: "archive:" + bucket, pack: { companies: { [companySlug(bucket)]: { name: bucket, jobs: arch, info: status[bucket] || {} } } } });
    }
  }
  return packs;
}

async function rebuildSnapshot(env, note) {
  const packs = await loadAllPacks(env);
  const status = await kvJson(env, "status", {});
  let open = [];
  const companies = {};
  const allForSitemap = [];
  for (const { key, pack } of packs) {
    for (const [slug, rec] of Object.entries(pack.companies || {})) {
      const arch = rec.jobs || [];
      const cname = rec.name || slug;
      const typ = (rec.info && rec.info.type) || (status[cname] && status[cname].type) || "";
      const liveOpen = arch.filter((j) => j.status === "open");
      open = open.concat(capNewest(liveOpen, snapshotCap(cname, typ)));
      for (const j of arch) {
        const js = j.companySlug || companySlug(j.company || cname);
        const row = companies[js] || { company: j.company || cname, slug: js, bucket: cname, pack: key, open: 0, closed: 0, lastmod: "", stage: rec.stage || j.stage || null };
        if (j.status === "open") row.open++; else row.closed++;
        if (j.lastSeen && j.lastSeen > row.lastmod) row.lastmod = j.lastSeen;
        if (key === "jobs:core" || (typ && ["greenhouse","ashby","lever","workable","smartrecruiters","recruitee","bamboohr","teamtailor","breezy","pinpoint","rippling","gem"].includes(typ))) {
          row.pack = key;
          row.bucket = cname;
        }
        if (j.stage && !row.stage) row.stage = j.stage;
        companies[js] = row;
        allForSitemap.push({
          companySlug: js,
          slug: j.slug, lastSeen: j.lastSeen, status: j.status, company: j.company || cname,
          dept: j.dept, title: j.title, location: j.location || "", source: j.source || "",
          workplace: j.workplace || "", pack: key, bucket: cname,
        });
      }
    }
  }
  open = dedupeJobs(sortNewest(open));
  if (open.length > MAX_SNAPSHOT) open = open.slice(0, MAX_SNAPSHOT);
  if (!open.length) {
    const prev = await kvJson(env, "snapshot", null);
    if (prev && prev.jobs && prev.jobs.length) return { keptPrevious: true };
    return { empty: true };
  }
  const now = Date.now();
  for (const j of open) {
    j.days = daysFrom(j.publishedAt || j.lastSeen);
    j.isNew = j.days <= 7;
  }
  const snap = {
    generatedAt: isoDate(now),
    generatedAtEt: formatEt(now),
    count: open.length,
    jobs: open.map(slimSnapshotJob),
    feeds: status,
    note: note || {},
  };
  await kvPut(env, "snapshot", snap);
  try {
    // Compact "new in the last 72h" list for the email job alerts (one extra KV write per refresh cycle).
    await kvPut(env, "alertfeed", buildAlertFeed(open, snap.generatedAt));
  } catch (e) { /* alerts must never break the refresh pipeline */ }
  const companyList = Object.values(companies).sort((a, b) => a.company.localeCompare(b.company));
  await kvPut(env, "catalog", { generatedAt: snap.generatedAt, generatedAtEt: snap.generatedAtEt, companies: companyList, jobs: allForSitemap });
  const lastmod = snap.generatedAt.slice(0, 10);
  const sm = buildSitemap(lastmod, companyList, allForSitemap);
  await env.BOARD.put("sitemap", sm);
  return { count: open.length, companies: companyList.length };
}


function applySalaryIndex(jobs, idx) {
  if (!idx || !jobs) return jobs;
  const byUrl = idx.byUrl || {};
  const byKey = idx.byKey || {};
  for (const j of jobs) {
    if (j.salMin || j.salMax) continue;
    const u = String(j.applyUrl || j.sourceUrl || "").replace(/\/+$/, "").toLowerCase();
    const k = String(j.company || "").trim().toLowerCase() + "|" + String(j.title || "").trim().toLowerCase();
    const pay = (u && byUrl[u]) || byKey[k];
    if (pay) {
      j.salMin = pay.salMin;
      j.salMax = pay.salMax;
      j.salText = pay.salText;
    }
  }
  return jobs;
}

async function loadSnapJobs(env) {
  const snap = await kvJson(env, "snapshot", { jobs: [], generatedAtEt: "" });
  const idx = await kvJson(env, "salaryIndex", null);
  if (idx) applySalaryIndex(snap.jobs || [], idx);
  return snap;
}

const EXTRA_SITEMAP_PATHS = ["/guides","/guides/startup-jobs-with-no-experience","/guides/startup-equity-and-stock-options","/industries","/industries/ai-startups-hiring-engineers","/industries/remote-fintech-startup-jobs","/industries/highest-paying-startup-sales-jobs","/industries/product-management-careers","/funding","/funding/raised-this-month","/funding/newly-funded-hiring","/funding/backed-by-major-vc","/funding/emerging-american-startups","/blog","/blog/best-startups-to-work-for-in-america","/blog/startup-jobs-that-pay-over-150k","/blog/how-to-find-startup-jobs-before-everyone-else","/blog/working-at-a-startup-vs-a-big-corporation","/blog/do-startup-employees-get-equity","/blog/best-cities-for-startup-jobs-in-america","/blog/highest-paying-startup-engineering-jobs","/blog/best-fintech-startups-to-work-for","/blog/startups-that-recently-raised-series-a-funding","/blog/how-to-negotiate-startup-job-offers","/blog/where-to-find-remote-ai-jobs","/locations","/locations/remote","/locations/new-york-city","/locations/san-francisco","/locations/los-angeles","/locations/seattle","/locations/boston","/locations/austin","/locations/chicago","/locations/denver","/locations/miami","/locations/washington-dc","/locations/atlanta","/locations/dallas","/locations/houston","/locations/philadelphia","/locations/san-diego","/locations/portland","/locations/minneapolis","/locations/phoenix","/locations/raleigh","/locations/nashville","/locations/salt-lake-city","/locations/detroit","/locations/pittsburgh","/locations/columbus","/locations/tampa","/locations/charlotte","/locations/san-jose"];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}


async function jobsForCompany(env, entry, slug) {
  const key = (entry && entry.pack) || "";
  if (key && key.startsWith("jobs:")) {
    const pack = await kvJson(env, key, { companies: {} });
    const rec = (pack.companies || {})[slug] || Object.values(pack.companies || {}).find((r) => companySlug(r.name) === slug);
    if (rec && rec.jobs) return rec.jobs.filter((j) => (j.companySlug || companySlug(j.company)) === slug || j.company === (entry.company || rec.name));
  }
  const fallback = await kvJson(env, "archive:" + (entry.bucket || entry.company || slug), []);
  return (fallback || []).filter((j) => (j.companySlug || companySlug(j.company)) === slug || j.company === entry.company);
}

async function handlePages(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (path === "/snapshot.json" || path === "/jobs.json") {
    // Serve the stored JSON string as-is to avoid a costly parse/stringify on every homepage load.
    const raw = await env.BOARD.get("snapshot");
    if (!raw) return json({ generatedAt: null, count: 0, jobs: [], error: "Snapshot not ready yet; scheduled refresh is running." }, 503);
    return new Response(raw, { headers: JSON_HEADERS });
  }
  if (path === "/salaries.json") {
    const raw = await env.BOARD.get("salaryIndex");
    return new Response(raw || "{\"byUrl\":{},\"byKey\":{}}", { headers: JSON_HEADERS });
  }
  if (path === "/sitemap.xml") {
    let sm = await env.BOARD.get("sitemap");
    if (!sm) sm = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE}/</loc></url></urlset>`;
    if (!sm.includes("/guides/startup-internships")) {
      const cat = await kvJson(env, "catalog", { companies: [], jobs: [] });
      if ((cat.jobs || []).length) {
        const lastmod = (new Date()).toISOString().slice(0, 10);
        sm = buildSitemap(lastmod, cat.companies || [], cat.jobs || []);
        await env.BOARD.put("sitemap", sm);
      } else if (!sm.includes("/guides/startup-internships")) {
        const lastmod = (new Date()).toISOString().slice(0, 10);
        sm = sm.replace("</urlset>", `  <url><loc>${SITE}/guides/startup-internships</loc><lastmod>${lastmod}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>\n</urlset>`);
      }
    } else if (!sm.includes("/blog/startup-jobs-that-pay-over-150k")) {
      const lastmod = (new Date()).toISOString().slice(0, 10);
      const extra = EXTRA_SITEMAP_PATHS.map((loc) => `  <url><loc>${SITE}${loc}</loc><lastmod>${lastmod}</lastmod><changefreq>daily</changefreq><priority>0.7</priority></url>`).join("\n");
      sm = sm.replace("</urlset>", extra + "\n</urlset>");
    }
    return new Response(sm, { headers: XML_HEADERS });
  }
  if (path === "/sources") return new Response(renderSourcesPage(), { headers: HTML_HEADERS });

  if (path === "/companies") {
    const cat = await kvJson(env, "catalog", { companies: [], generatedAtEt: "" });
    return new Response(renderCompaniesIndex(cat.companies || [], cat.generatedAtEt), { headers: HTML_HEADERS });
  }
  const co = path.match(/^\/companies\/([^/]+)$/);
  if (co) {
    const slug = decodeURIComponent(co[1]);
    const cat = await kvJson(env, "catalog", { companies: [], generatedAtEt: "" });
    const entry = (cat.companies || []).find((c) => c.slug === slug);
    if (!entry) return new Response(renderCompanyPage(slug, [], cat.generatedAtEt), { status: 404, headers: HTML_HEADERS });
    const jobs = await jobsForCompany(env, entry, slug);
    return new Response(renderCompanyPage(entry.company, jobs, cat.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/roles") {
    const cat = await kvJson(env, "catalog", { jobs: [], generatedAtEt: "" });
    const counts = {};
    for (const j of cat.jobs || []) {
      const d = j.dept || "Operations";
      counts[d] = counts[d] || { open: 0, closed: 0 };
      if (j.status === "open") counts[d].open++; else counts[d].closed++;
    }
    return new Response(renderRolesIndex(counts, cat.generatedAtEt), { headers: HTML_HEADERS });
  }
  const role = path.match(/^\/roles\/([^/]+)$/);
  if (role) {
    const slug = role[1];
    const dept = Object.keys(DEPT_SLUGS).find((k) => DEPT_SLUGS[k] === slug) || "Operations";
    const cat = await kvJson(env, "catalog", { jobs: [], generatedAtEt: "", companies: [] });
    // catalog jobs are slim; load archives for matching titles is heavy.
    // Use slim catalog entries for listing; job pages load full records.
    const jobs = (cat.jobs || []).filter((j) => (j.dept || "Operations") === dept).map((j) => ({
      ...j, companySlug: j.companySlug, title: j.title, company: j.company, location: j.location || "", workplace: "", source: "", status: j.status,
    }));
    return new Response(renderRolePage(dept, jobs, cat.generatedAtEt), { headers: HTML_HEADERS });
  }
  const jobp = path.match(/^\/jobs\/([^/]+)\/([^/]+)$/);
  if (jobp) {
    const cslug = decodeURIComponent(jobp[1]);
    const jslug = decodeURIComponent(jobp[2]);
    const cat = await kvJson(env, "catalog", { companies: [] });
    const entry = (cat.companies || []).find((c) => c.slug === cslug);
    const slim = (cat.jobs || []).find((j) => j.companySlug === cslug && j.slug === jslug);
    const jobs = await jobsForCompany(env, entry || slim || {}, cslug);
    const job = jobs.find((j) => j.slug === jslug && ((j.companySlug || companySlug(j.company)) === cslug));
    if (!job) return new Response(layout404(), { status: 404, headers: HTML_HEADERS });
    const sameCo = jobs.filter((j) => (j.companySlug || companySlug(j.company)) === cslug);
    const pool = (cat.jobs || []).concat(sameCo);
    const related = similarJobs(job, pool, 6);
    return new Response(renderJobPage(job, sameCo, related), { headers: HTML_HEADERS });
  }

  const snapForPages = async () => await loadSnapJobs(env);

  if (path === "/guides") {
    const snap = await snapForPages();
    return new Response(renderGuidesIndex(snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/guides/startup-jobs-with-no-experience") {
    const snap = await snapForPages();
    return new Response(renderEntryLevelPage(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/guides/startup-internships") {
    const snap = await snapForPages();
    return new Response(renderInternshipsPage(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/guides/startup-equity-and-stock-options") {
    const snap = await snapForPages();
    return new Response(renderEquityGuide(snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/industries") {
    const snap = await snapForPages();
    return new Response(renderIndustriesHub(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/industries/ai-startups-hiring-engineers") {
    const snap = await snapForPages();
    return new Response(renderAiEngineersPage(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/industries/remote-fintech-startup-jobs") {
    const snap = await snapForPages();
    return new Response(renderRemoteFintechPage(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/industries/highest-paying-startup-sales-jobs") {
    const snap = await snapForPages();
    return new Response(renderSalesPayPage(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/industries/product-management-careers") {
    const snap = await snapForPages();
    return new Response(renderPmPage(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/funding") {
    const snap = await snapForPages();
    return new Response(renderFundingHub(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/funding/raised-this-month") {
    const snap = await snapForPages();
    return new Response(renderRaisedThisMonth(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/funding/newly-funded-hiring") {
    const snap = await snapForPages();
    return new Response(renderNewlyFundedHiring(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/funding/backed-by-major-vc") {
    const snap = await snapForPages();
    return new Response(renderMajorVcPage(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/funding/emerging-american-startups") {
    const snap = await snapForPages();
    return new Response(renderEmergingPage(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  if (path === "/blog") {
    const snap = await snapForPages();
    return new Response(renderBlogIndex(snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  const blog = path.match(/^\/blog\/([a-z0-9-]+)$/);
  if (blog) {
    const snap = await snapForPages();
    const html = renderBlogPost(blog[1], snap.jobs || [], snap.generatedAtEt);
    if (!html) return new Response(layout404(), { status: 404, headers: HTML_HEADERS });
    return new Response(html, { headers: HTML_HEADERS });
  }
  if (path === "/locations") {
    const snap = await snapForPages();
    return new Response(renderLocationsHub(snap.jobs || [], snap.generatedAtEt), { headers: HTML_HEADERS });
  }
  const locRole = path.match(/^\/locations\/([a-z0-9-]+)\/([a-z0-9-]+)$/);
  if (locRole) {
    const snap = await snapForPages();
    const html = renderLocationRolePage(locRole[1], locRole[2], snap.jobs || [], snap.generatedAtEt);
    if (!html) return new Response(layout404(), { status: 404, headers: HTML_HEADERS });
    return new Response(html, { headers: HTML_HEADERS });
  }
  const loc = path.match(/^\/locations\/([a-z0-9-]+)$/);
  if (loc) {
    const snap = await snapForPages();
    const html = renderLocationPage(loc[1], snap.jobs || [], snap.generatedAtEt);
    if (!html) return new Response(layout404(), { status: 404, headers: HTML_HEADERS });
    return new Response(html, { headers: HTML_HEADERS });
  }
  return null;
}

function layout404() {
  return `<!doctype html><html lang="en-US"><head><meta charset="utf-8"><title>Not found — Startboard</title><meta name="robots" content="noindex"></head><body><p>That job or page is not in the archive. <a href="/">Back to Startboard</a>.</p></body></html>`;
}

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      const host = url.hostname.toLowerCase();
      if (url.protocol === "http:" || REDIRECT_HOSTS.has(host)) {
        return new Response(null, {
          status: 301,
          headers: {
            location: SITE + url.pathname + url.search,
            "cache-control": "public, max-age=3600",
          },
        });
      }
      const path = url.pathname;
      // Google Search Console account-level HTML file must be served at this exact URL (200, no .html rewrite).
      if (path === "/googlea5fec50d95725a24.html") {
        return new Response("google-site-verification: googlea5fec50d95725a24.html\n", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
        });
      }
      if (path === "/snapshot.json" || path === "/jobs.json" || path === "/salaries.json" || path === "/sitemap.xml" || path.startsWith("/companies") || path.startsWith("/roles") || path.startsWith("/jobs/") || path === "/sources" || path.startsWith("/guides") || path.startsWith("/industries") || path.startsWith("/funding") || path.startsWith("/blog") || path.startsWith("/locations")) {
        const page = await handlePages(request, env);
        if (page) {
          if ((path === "/snapshot.json" || path === "/jobs.json") && page.status === 503) {
            ctx.waitUntil(processOne(env).catch(() => {}));
          }
          return page;
        }
      }
      if (path.startsWith("/alerts") || path.startsWith("/api/alerts/")) {
        const r = await handleAlerts(request, env);
        if (r) return r;
      }
      const assetRequest = url.protocol === "http:"
        ? new Request("https:" + request.url.slice("http:".length), request)
        : request;
      if (path === "/" && request.method === "GET" && alertsEnabled(env)) {
        return injectHomeLink(await env.ASSETS.fetch(assetRequest));
      }
      return env.ASSETS.fetch(assetRequest);
    } catch (e) {
      return new Response("Error", { status: 500 });
    }
  },
  async scheduled(controller, env, ctx) {
    if (controller.cron === ALERT_CRON) {
      try { await runAlerts(env); } catch (e) { console.log("alerts: run failed " + String((e && e.message) || e).slice(0, 80).replace(/[^\w :.-]/g, "")); }
      return;
    }
    if (env.ALERTS_ONLY === "1") return;
    const result = await processOne(env);
    ctx.waitUntil(Promise.resolve(result));
  },
};
