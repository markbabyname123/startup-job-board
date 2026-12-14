import { FUNNEL_JS } from "./funnel-js.js";
import { renderFundedHiringPage, mergeFundedData, FUNDED_DATA_KEY, FUNDED_PAGE_PATH } from "./funded.js";
import { refreshFormD } from "./formd.js";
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
  renderJobPage, renderSourcesPage, buildSitemap, buildSitemaps, renderArchivedJobPage,
} from "./pages.js";
import {
  renderGuidesIndex, renderEntryLevelPage, renderInternshipsPage, renderEquityGuide,
  renderIndustriesHub, renderAiEngineersPage, renderRemoteFintechPage,
  renderSalesPayPage, renderPmPage, renderFundingHub, renderRaisedThisMonth,
  renderNewlyFundedHiring, renderMajorVcPage, renderEmergingPage,
} from "./content.js";
import { renderBlogIndex, renderBlogPost } from "./blog.js";
import { renderLocationsHub, renderLocationPage, renderLocationRolePage } from "./locations.js";
import { similarJobs, METROS, BLOG_POSTS, openLandingJobs } from "./filters.js";
import { homeHubLinks, hubCandidates, planUnlock, applyRobots, renderStatePage, renderLegalPage, stateCounts, legalJobs, longtailCandidates, renderLongtailPage, longtailLinks, LEVELS } from "./hubs.js";
import { metroMatches } from "./filters.js";
import { cleanCompany, toSafeDesc } from "./jobld.js";
import { isInternshipJob, isEntryLevelJob, isRemoteJob, openJobs } from "./filters.js";
import { buildHomeFeatured, renderHome } from "./home.js";
import { withReferral } from "./referral.js";
import { handleAlerts, runAlerts, buildAlertFeed, injectHomeLink, enabled as alertsEnabled, ALERT_CRON } from "./alerts.js";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=120" };
const HTML_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=120" };
const PAGE_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=1800" };
const XML_HEADERS = { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300" };

async function fetchText(url, opts = {}) {
  const timeoutMs = opts.timeoutMs || 12000;
  const maxBytes = opts.maxBytes || 0;
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json, application/rss+xml, text/xml, */*" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    try { if (res.body) await res.body.cancel(); } catch (e) { /* ignore */ }
    throw new Error("http " + res.status);
  }
  const announced = Number(res.headers.get("content-length") || 0);
  if (maxBytes && announced > maxBytes) {
    try { if (res.body) await res.body.cancel(); } catch (e) { /* ignore */ }
    throw new Error("too large " + announced);
  }
  if (!maxBytes || !res.body || !res.body.getReader) {
    const text = await res.text();
    if (maxBytes && text.length > maxBytes) throw new Error("too large " + text.length);
    return { status: res.status, text };
  }
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      try { await reader.cancel(); } catch (e) { /* ignore */ }
      throw new Error("too large " + size);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.byteLength; }
  return { status: res.status, text: new TextDecoder("utf-8").decode(bytes) };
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


const memCache = new Map();
const MEM_TTL_MS = 120000;
const JSHARD_COUNT = 16;

async function kvJsonCached(env, key, fallback) {
  const hit = memCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.val;
  const val = await kvJson(env, key, fallback);
  if (memCache.size > 40) {
    for (const k of memCache.keys()) { if (k.startsWith("jobd:")) memCache.delete(k); }
    if (memCache.size > 40) memCache.clear();
  }
  memCache.set(key, { exp: Date.now() + MEM_TTL_MS, val });
  return val;
}

// IndexNow key (public by design: it is also served at /<key>.txt).
// Dec 13 2026: Bing/api.indexnow.org answered 403 UserForbiddedToAccessSite for the first key, so pings use a
// fresh key; the old key file stays served so earlier submissions remain verifiable.
const INDEXNOW_KEY_OLD = "ce12c6853c97cca585607d7800fa3f53";
const INDEXNOW_KEY = "83ed6f29f25130375ea32d74ad154d6d";

async function pingIndexNow(urls) {
  if (!urls || !urls.length) return;
  const host = new URL(SITE).host;
  const body = JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: SITE + "/" + INDEXNOW_KEY + ".txt", urlList: urls.slice(0, 10000) });
  const out = [];
  for (const ep of ["https://api.indexnow.org/indexnow", "https://www.bing.com/indexnow", "https://yandex.com/indexnow"]) {
    try {
      const r = await fetch(ep, { method: "POST", headers: { "content-type": "application/json; charset=utf-8", "user-agent": "StartboardBot/1.0 (+https://startupjobsusa.com/sources)" }, body, signal: AbortSignal.timeout(10000) });
      out.push(r.status);
      if (r.status === 200 || r.status === 202) break;
    } catch (e) { out.push("err"); }
  }
  return out.join(",");
}

/** Gradual unlock of new indexable hub URLs (see hubs.js). One KV write when it changes. */
async function hubPlan(env, landing) {
  const prev = await kvJson(env, "hubUnlock", null);
  const cands = hubCandidates(landing).concat(longtailCandidates(landing));
  const plan = planUnlock(prev, cands, new Date());
  plan.counts = new Map(cands.map((c) => [c.path, c.n]));
  if (!prev || plan.newly.length || prev.week !== plan.state.week) await kvPut(env, "hubUnlock", plan.state);
  if (plan.newly.length) {
    try { await pingIndexNow(plan.newly.map((p) => SITE + p)); } catch (e) { /* best effort */ }
  }
  return plan;
}


/** Sitemap index + child files, and IndexNow pings for job URLs first seen since the last ping. */
async function writeSitemaps(env, lastmod, companies, catalogJobs, landing, plan) {
  const sm = buildSitemaps(lastmod, companies, catalogJobs, landing, plan);
  for (const [name, xml] of Object.entries(sm.files)) await env.BOARD.put("sitemapfile:" + name, xml);
  await env.BOARD.put("sitemap", sm.index);
  try {
    const st = await kvJson(env, "indexnowJobs", null);
    const since = (st && st.since) || new Date(Date.now() - 36 * 3600000).toISOString();
    const fresh = [];
    for (const j of catalogJobs || []) {
      if (j.status === "open" && j.firstSeen && j.firstSeen > since) fresh.push(`${SITE}/jobs/${encodeURIComponent(j.companySlug)}/${encodeURIComponent(j.slug)}`);
      else if (j.status === "closed" && j.closedAt && j.closedAt > since) fresh.push(`${SITE}/jobs/${encodeURIComponent(j.companySlug)}/${encodeURIComponent(j.slug)}`);
    }
    const urls = [SITE + "/", SITE + "/sitemap.xml", ...fresh].slice(0, 9000);
    const status = await pingIndexNow(urls);
    const ok = /\b20[02]\b/.test(String(status));
    // Only move the cursor forward when a search engine accepted the batch, so a 429 retries next rebuild.
    await kvPut(env, "indexnowJobs", { since: ok ? new Date().toISOString() : since, lastCount: urls.length, lastStatus: status, at: new Date().toISOString(), sitemapCounts: sm.counts });
  } catch (e) { /* best effort */ }
  return sm.counts;
}

/** Full job records (with descriptions and stated pay) for one company, cached per company. */
const JOBD_V = 5;
const ENRICH_TYPES = new Set(["greenhouse", "ashby", "lever"]);
function needsEnrich(jobs, info) {
  if (!info || !ENRICH_TYPES.has(info.type) || !info.token) return false;
  const open = (jobs || []).filter((j) => j.status === "open");
  if (!open.length) return false;
  const missing = open.filter((j) => !j.descHtml || String(j.descHtml).length < 400).length;
  return missing / open.length > 0.3;
}
/** Big boards are parsed in slim mode without descriptions; fetch the official board once and fill them in. */
async function enrichDescriptions(jobs, info) {
  let res;
  try {
    res = await fetchText(atsUrl(info.type, info.token), { timeoutMs: 20000, maxBytes: 30 * 1024 * 1024 });
  } catch (e) { return 0; }
  let data;
  try { data = JSON.parse(res.text); } catch (e) { return 0; }
  const by = new Map();
  const norm = (u) => String(u || "").replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
  const idOf = (u) => (String(u || "").match(/(?:gh_jid=|\/jobs\/)(\d{5,})/) || [])[1] || "";
  if (info.type === "greenhouse") {
    for (const r of data.jobs || []) { const d = r.content || ""; by.set(norm(r.absolute_url), d); if (r.id) by.set("gh:" + r.id, d); }
  } else if (info.type === "ashby") {
    for (const r of data.jobs || []) { const d = r.descriptionHtml || r.descriptionPlain || ""; by.set(norm(r.jobUrl), d); by.set(norm(r.applyUrl), d); if (r.id) by.set("ab:" + r.id, d); }
  } else if (info.type === "lever") {
    for (const r of Array.isArray(data) ? data : []) {
      const lists = (r.lists || []).map((l) => `<h3>${String(l.text || "")}</h3><ul>${l.content || ""}</ul>`).join("");
      const d = (r.description || r.descriptionPlain || "") + lists + (r.additional || "");
      by.set(norm(r.hostedUrl), d); by.set(norm(r.applyUrl), d);
    }
  }
  let n = 0;
  for (const j of jobs) {
    if (j.descHtml && String(j.descHtml).length >= 400) continue;
    const u = j.applyUrl || j.sourceUrl || "";
    let d = by.get(norm(u)) || by.get(norm(j.sourceUrl));
    if (!d && info.type === "greenhouse") d = by.get("gh:" + idOf(u));
    if (!d && info.type === "ashby") { const m = String(u).match(/([0-9a-f]{8}-[0-9a-f-]{27,})/i); if (m) d = by.get("ab:" + m[1]); }
    if (d) { const safe = toSafeDesc(d); if (safe.length >= 400) { j.descHtml = safe; n++; } }
  }
  return n;
}
async function companyDetail(env, cslug, entry) {
  const key = "jobd:" + cslug;
  const lastmod = (entry && entry.lastmod) || "";
  const cached = await kvJsonCached(env, key, null);
  if (cached && cached.v === JOBD_V && cached.lastmod === lastmod) {
    if (cached.need && !cached.tried) {
      cached.tried = true;
      cached.enriched = await enrichDescriptions(cached.jobs || [], cached.info);
      await env.BOARD.put(key, JSON.stringify(cached)).catch(() => {});
    }
    return cached.jobs || [];
  }
  if (!entry || !entry.pack || !String(entry.pack).startsWith("jobs:")) return (cached && cached.jobs) || [];
  const pack = await kvJson(env, entry.pack, null);
  if (!pack) return (cached && cached.jobs) || [];
  const groups = {};
  const infos = {};
  for (const rec of Object.values(pack.companies || {})) {
    for (const j of rec.jobs || []) {
      const cs = j.companySlug || companySlug(j.company || rec.name);
      (groups[cs] = groups[cs] || []).push(j);
      if (!infos[cs]) {
        if (rec.info && rec.info.type && rec.info.token) infos[cs] = { type: rec.info.type, token: rec.info.token };
        else {
          const f = CORE_FEEDS.find((x) => x.company === rec.name || companySlug(x.company) === cs);
          if (f) infos[cs] = { type: f.type, token: f.token };
        }
      }
    }
  }
  const index = await kvJsonCached(env, "companyIndex", {});
  const writes = [];
  for (const [cs, arr] of Object.entries(groups)) {
    const e = (index || {})[cs];
    if (cs !== cslug && (!e || e.pack !== entry.pack)) continue;
    const info = infos[cs] || null;
    const need = needsEnrich(arr, info);
    const val = { v: JOBD_V, lastmod: (e && e.lastmod) || "", jobs: arr, info, need, tried: false };
    if (cs === cslug && need) { val.tried = true; val.enriched = await enrichDescriptions(arr, info); }
    if (cs === cslug) memCache.set("jobd:" + cs, { exp: Date.now() + MEM_TTL_MS, val });
    writes.push(["jobd:" + cs, val]);
  }
  for (let i = 0; i < writes.length; i += 25) {
    await Promise.all(writes.slice(i, i + 25).map(([k, v]) => env.BOARD.put(k, JSON.stringify(v)).catch(() => {})));
  }
  return groups[cslug] || [];
}

/** Precomputed "similar open jobs" pool: dept|metro -> newest open job refs. */
function buildSimPool(jobs, metroMembers) {
  const ref = (j) => ({ t: j.title, c: j.company, cs: j.companySlug, s: j.slug, l: String(j.location || "").slice(0, 60), p: String(j.publishedAt || j.firstSeen || "").slice(0, 10) });
  const newest = (arr) => arr.slice().sort((a, b) => String(b.publishedAt || b.firstSeen || "").localeCompare(String(a.publishedAt || a.firstSeen || "")));
  const pool = {};
  const byDept = {};
  for (const j of jobs) (byDept[j.dept || "Operations"] = byDept[j.dept || "Operations"] || []).push(j);
  for (const [d, arr] of Object.entries(byDept)) {
    const seen = new Set();
    pool[d + "|"] = newest(arr).filter((j) => !seen.has(j.companySlug) && seen.add(j.companySlug)).slice(0, 12).map(ref);
  }
  for (const [ms, members] of metroMembers) {
    const bd = {};
    for (const j of members) (bd[j.dept || "Operations"] = bd[j.dept || "Operations"] || []).push(j);
    for (const [d, arr] of Object.entries(bd)) {
      const seen = new Set();
      pool[d + "|" + ms] = newest(arr).filter((j) => !seen.has(j.companySlug) && seen.add(j.companySlug)).slice(0, 10).map(ref);
    }
  }
  return pool;
}

function jobShardKey(cslug) {
  let h = 0;
  const s = String(cslug || "");
  for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0;
  return "jshard:" + ((h >>> 0) % JSHARD_COUNT).toString(16);
}

function roleCounts(allJobs) {
  const counts = {};
  for (const j of allJobs || []) {
    const d = j.dept || "Operations";
    counts[d] = counts[d] || { open: 0, closed: 0 };
    if (j.status === "open") counts[d].open++; else counts[d].closed++;
  }
  return counts;
}

function mergeJobRecord(slim, full) {
  if (!full) return slim;
  const rec = { ...slim, ...full };
  return rec;
}


function catalogStats(jobs) {
  const open = openJobs(jobs);
  const cos = new Set();
  let remote = 0;
  for (const j of open) {
    cos.add(j.companySlug || j.company || "");
    if (isRemoteJob(j)) remote++;
  }
  return { totalOpen: open.length, totalCompanies: cos.size, totalRemote: remote };
}

function siteMetaPayload(snap, stats) {
  const listed = (snap && snap.listed) || (snap && snap.jobs && snap.jobs.length) || 0;
  const st = stats || { totalOpen: snap && (snap.totalOpen || snap.count) || listed, totalCompanies: (snap && snap.totalCompanies) || 0, totalRemote: (snap && snap.totalRemote) || 0 };
  return {
    generatedAt: snap.generatedAt,
    generatedAtEt: snap.generatedAtEt,
    count: st.totalOpen,
    listed,
    totalOpen: st.totalOpen,
    totalCompanies: st.totalCompanies,
    totalRemote: st.totalRemote,
  };
}

async function writeHttpIndexes(env, snap, companyList, allForSitemap, opts = {}) {
  const pagesOnly = !!opts.pagesOnly;
  const et = snap.generatedAtEt || "";
  const snapJobs = snap.jobs || [];
  try { await kvPut(env, "homeFeatured", { generatedAt: snap.generatedAt, jobs: buildHomeFeatured(snapJobs) }); } catch (e) { /* homepage falls back to static */ }
  const stats0 = (snap.totalOpen != null) ? { totalOpen: snap.totalOpen, totalCompanies: snap.totalCompanies || 0, totalRemote: snap.totalRemote || 0 } : catalogStats(allForSitemap);
  if (!pagesOnly) await kvPut(env, "siteMeta", siteMetaPayload(snap, stats0));
  if (!pagesOnly) {
  const index = {};
  for (const c of companyList || []) if (c && c.slug) index[c.slug] = c;
  await kvPut(env, "companyIndex", index);
  await kvPut(env, "rolesIndex", roleCounts(allForSitemap));

  const shards = Array.from({ length: JSHARD_COUNT }, () => []);
  const descBy = new Map();
  for (const j of snapJobs) descBy.set(String(j.companySlug || "") + "/" + String(j.slug || ""), j);
  const seen = new Set();
  for (const j of allForSitemap || []) {
    const k = String(j.companySlug || "") + "/" + String(j.slug || "");
    seen.add(k);
    const rec = mergeJobRecord(j, descBy.get(k));
    let h = 0;
    const s = String(j.companySlug || "");
    for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0;
    shards[(h >>> 0) % JSHARD_COUNT].push(rec);
  }
  for (const j of snapJobs) {
    const k = String(j.companySlug || "") + "/" + String(j.slug || "");
    if (seen.has(k)) continue;
    let h = 0;
    const s = String(j.companySlug || "");
    for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0;
    shards[(h >>> 0) % JSHARD_COUNT].push(j);
  }
  for (let i = 0; i < JSHARD_COUNT; i++) {
    await kvPut(env, "jshard:" + i.toString(16), shards[i]);
  }
  }

  // Location, guide, and industry pages must use the full open catalog, not the
  // 2500-job homepage snapshot. The snapshot cap made many city+role pages look
  // empty (noindex) even though the sitemap listed them from the full catalog.
  const jobs = openLandingJobs(allForSitemap, snapJobs);
  const plan = opts.plan || null;
  const R = (path, html) => applyRobots(html, path, plan);
  const pages = {
    "/sources": renderSourcesPage(),
    "/companies": renderCompaniesIndex(companyList || [], et),
    "/roles": renderRolesIndex(roleCounts(allForSitemap), et, { legal: legalJobs(jobs).length, interns: jobs.filter(isInternshipJob).length, entry: jobs.filter(isEntryLevelJob).length }),
    "/roles/legal": R("/roles/legal", renderLegalPage(jobs, et)),
    "/guides": renderGuidesIndex(et),
    "/guides/startup-jobs-with-no-experience": renderEntryLevelPage(jobs, et),
    "/guides/startup-internships": renderInternshipsPage(jobs, et),
    "/guides/startup-equity-and-stock-options": renderEquityGuide(et),
    "/industries": renderIndustriesHub(jobs, et),
    "/industries/ai-startups-hiring-engineers": renderAiEngineersPage(jobs, et),
    "/industries/remote-fintech-startup-jobs": renderRemoteFintechPage(jobs, et),
    "/industries/highest-paying-startup-sales-jobs": renderSalesPayPage(jobs, et),
    "/industries/product-management-careers": renderPmPage(jobs, et),
    "/funding": renderFundingHub(jobs, et),
    "/funding/raised-this-month": renderRaisedThisMonth(jobs, et),
    "/funding/newly-funded-hiring": renderNewlyFundedHiring(jobs, et),
    "/funding/backed-by-major-vc": renderMajorVcPage(jobs, et),
    "/funding/emerging-american-startups": renderEmergingPage(jobs, et),
    "/blog": renderBlogIndex(et),
    "/locations": renderLocationsHub(jobs, et),
  };
  for (const [dept, slug] of Object.entries(DEPT_SLUGS)) {
    const list = (allForSitemap || []).filter((j) => (j.dept || "Operations") === dept);
    pages["/roles/" + slug] = renderRolePage(dept, list, et);
  }
  for (const p of BLOG_POSTS || []) {
    let html;
    if (p.slug === "startups-that-recently-raised-series-a-funding") {
      const fd = await kvJson(env, FUNDED_DATA_KEY, null).catch(() => null);
      html = renderBlogPost(p.slug, jobs, et, { funded: mergeFundedData(fd) });
    } else {
      html = renderBlogPost(p.slug, jobs, et);
    }
    if (html) pages["/blog/" + p.slug] = html;
  }
  // Location pages first and immediately, so a timeout cannot leave city+role
  // URLs in the sitemap with a stale noindex body.
  for (const m of METROS || []) {
    const html = R("/locations/" + m.slug, renderLocationPage(m.slug, jobs, et));
    if (html) {
      pages["/locations/" + m.slug] = html;
      await kvPut(env, "page:/locations/" + m.slug, html);
    }
    for (const [dept, slug] of Object.entries(DEPT_SLUGS)) {
      const html2 = R("/locations/" + m.slug + "/" + slug, renderLocationRolePage(m.slug, slug, jobs, et));
      if (html2) {
        pages["/locations/" + m.slug + "/" + slug] = html2;
        await kvPut(env, "page:/locations/" + m.slug + "/" + slug, html2);
      }
    }
  }
  // US state hubs (every state with at least one open role; robots/sitemap follow the unlock plan).
  for (const st of stateCounts(jobs)) {
    const p = "/locations/" + st.slug;
    pages[p] = R(p, renderStatePage(st.slug, jobs, et));
  }
  // Parent hubs link to their indexable long-tail children.
  if (plan) {
    for (const [path, html] of Object.entries(pages)) {
      if (!html || !(path.startsWith("/roles/") || path.startsWith("/locations/"))) continue;
      const label = (L) => {
        const parts = path.split("/");
        const m = (METROS || []).find((x) => x.slug === parts[2]);
        const dept = Object.keys(DEPT_SLUGS).find((k) => DEPT_SLUGS[k] === (path.startsWith("/roles/") ? parts[2] : parts[3]));
        const role = dept ? dept.toLowerCase() : "startup";
        if (m && m.slug === "remote") return `Remote ${L.lower} ${role} jobs`;
        return `${L.name} ${role} jobs${m ? " in " + m.name : ""}`;
      };
      const links = longtailLinks(path, plan, label);
      if (links) pages[path] = html.replace("</main>", links + "</main>");
    }
  }
  for (const [path, html] of Object.entries(pages)) {
    if (html) await kvPut(env, "page:" + path, html);
  }
  // Mark this render version done once the core pages are stored, so a long-tail timeout
  // does not make every request re-run the whole rebuild (KV write budget).
  if (pagesOnly) await env.BOARD.put("pageRenderVersion", PAGE_RENDER_VERSION);
  // Long-tail hubs render last (heaviest step): if the waitUntil budget runs out here, the
  // role, state and core hub pages above are already written.
  // Similar-jobs pool for job pages, and long-tail role x city x level hubs.
  const metroMembers = new Map();
  for (const m of METROS || []) metroMembers.set(m.slug, jobs.filter((j) => metroMatches(m, j)));
  try { await kvPut(env, "simpool", buildSimPool(jobs, metroMembers)); } catch (e) { /* optional */ }
  const lt = longtailCandidates(jobs, metroMembers).filter((c) => c.n >= 3);
  for (const c of lt) {
    const html = R(c.path, renderLongtailPage(c.path, jobs, et));
    if (html) await env.BOARD.put("page:" + c.path, html, { expirationTtl: 4 * 86400 });
  }
}

const PAGE_RENDER_VERSION = "2026-12-13-hub-titles";
const RAW_TTL_S = 8 * 3600;
const PARSE_ACC_CAP = 220;
const PARSE_MAX_TICKS = 60;
const PARSE_MAX_MS = 6 * 3600 * 1000;

async function ensureHttpIndexes(env) {
  const gen = await env.BOARD.get("snapGen");
  const sm0 = await kvJson(env, "siteMeta", null);
  const ver0 = await env.BOARD.get("pageRenderVersion");
  if (gen && sm0 && sm0.generatedAt === gen && ver0 === PAGE_RENDER_VERSION) return { ok: true, skipped: "fresh-cheap" };
  const snap = await kvJson(env, "snapshot", null);
  if (!snap || !snap.jobs || !snap.jobs.length) return { ok: false, reason: "no snapshot" };
  const meta = await kvJson(env, "siteMeta", null);
  const probe = await env.BOARD.get("page:/locations");
  const ver = await env.BOARD.get("pageRenderVersion");
  if (meta && meta.generatedAt === snap.generatedAt && probe && ver === PAGE_RENDER_VERSION) return { ok: true, skipped: "fresh" };
  const cat = await kvJson(env, "catalog", { companies: [], jobs: [] });
  // Persist the full open-job totals before the heavy page render, so the
  // homepage headline can update even if writing every hub page times out.
  const stats = catalogStats(cat.jobs || []);
  await kvPut(env, "siteMeta", siteMetaPayload(snap, stats));
  // Write the sitemap first. Re-rendering every landing page can exhaust the
  // waitUntil budget; if that happens, the sitemap must still agree with robots.
  const lastmod = (snap.generatedAt || "").slice(0, 10);
  const landing = openLandingJobs(cat.jobs || [], snap.jobs || []);
  const plan = await hubPlan(env, landing);
  try { const hh = homeHubLinks(plan); if (hh) { await kvPut(env, "homeHubs", hh); memCache.delete("homeHubs"); } } catch (e) { /* best effort */ }
  await writeSitemaps(env, lastmod, cat.companies || [], cat.jobs || [], landing, plan);
  await writeHttpIndexes(env, snap, cat.companies || [], cat.jobs || [], { pagesOnly: true, plan });
  await env.BOARD.put("pageRenderVersion", PAGE_RENDER_VERSION);
  await kvPut(env, "siteMeta", siteMetaPayload(snap, catalogStats(cat.jobs || [])));
  return { ok: true, built: true, pages: true };
}

function cacheRequest(url) {
  const u = typeof url === "string" ? new URL(url) : url;
  // cv busts the edge cache for specific paths after out-of-band data fixes (manual DRV Staffing listings).
  return new Request(SITE + u.pathname + (EDGE_CACHE_BUST[u.pathname] || ""), { method: "GET" });
}
const EDGE_CACHE_BUST = {
  // Server-rendered homepage (Dec 12 2026).
  "/": "?cv=20261213hubs",
  "/jobs/confidential/litigation-paralegal-plaintiff-side-beverly-hills-drv00001": "?cv=20261207manual",
  "/jobs/confidential/residential-real-estate-attorney-transactional-new-york-drv00002": "?cv=20261207manual",
  "/jobs/confidential/employment-law-attorney-plaintiff-side-los-angeles-drv00003": "?cv=20261207manual",
  "/jobs/confidential/employment-law-attorney-plaintiff-side-san-diego-drv00004": "?cv=20261207manual",
  // Funded-and-hiring page rewrite and thin-page noindex on empty funding siblings.
  "/blog/startups-that-recently-raised-series-a-funding": "?cv=20261207funded2",
  "/funding/newly-funded-hiring": "?cv=20261207funded2",
  "/funding/backed-by-major-vc": "?cv=20261207funded2",
  "/funding/emerging-american-startups": "?cv=20261207funded2",
  "/sitemap-core.xml": "?cv=20261207funded2",
  // cv bust for the hand-added DRV Staffing listing drv00005 (Dec 8, 2026).
  "/jobs/confidential/miami-in-house-commercial-litigation-attorney-florida-remote-drv00005": "?cv=20261208drv5",
  "/sitemap-jobs-3.xml": "?cv=20261208drv5",
  // cv bust for the hand-added DRV Staffing listing drv00006 (NYC employment law attorney, Dec 8, 2026).
  "/jobs/confidential/employment-law-attorney-nyc-boutique-drv00006": "?cv=20261208drv6",
  "/companies/confidential": "?cv=20261208drv6",
  "/sitemap-jobs-2.xml": "?cv=20261208drv6",
};

async function homeWithData(env, assetRes) {
  const meta = await kvJsonCached(env, "siteMeta", null);
  let hf = await kvJsonCached(env, "homeFeatured", null);
  if (!hf || !hf.jobs || !hf.jobs.length) {
    const snap = await kvJson(env, "snapshot", null);
    if (snap && snap.jobs && snap.jobs.length) {
      hf = { generatedAt: snap.generatedAt, jobs: buildHomeFeatured(snap.jobs) };
      await kvPut(env, "homeFeatured", hf).catch(() => {});
      memCache.set("homeFeatured", { exp: Date.now() + MEM_TTL_MS, val: hf });
    }
  }
  const hubs = await kvJsonCached(env, "homeHubs", null);
  return renderHome(assetRes, meta, (hf && hf.jobs) || [], Date.now(), hubs);
}

function canUseEdgeCache(request, path) {
  return request.method === "GET" && !path.startsWith("/alerts") && !path.startsWith("/api/") && path !== "/stats.json" && path !== "/snapshot.json" && path !== "/jobs.json";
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
  // Watchdog: a slice parse that has not finished in PARSE_MAX_MS or PARSE_MAX_TICKS
  // ticks is abandoned (whatever was accumulated is committed), so one huge or
  // malformed feed can never stall the whole refresh again (Dec 4-7, 2026 stall).
  if (meta.parse) {
    meta.parse.ticks = (meta.parse.ticks || 0) + 1;
    const started = meta.parse.startedAt || 0;
    if (meta.parse.ticks > PARSE_MAX_TICKS || (started && now - started > PARSE_MAX_MS) || !started) {
      const p = meta.parse;
      meta.parse = null;
      meta.lastError = "parse abandoned " + String(p.company || p.id || "").slice(0, 60);
      try {
        if (p.kind === "ats-json") {
          const acc = (await kvJson(env, "parseacc", [])) || [];
          if (acc.length) await commitSource(env, sourceKey("ats", p.company), p.company, acc, { type: p.type, token: p.token, raw: p.rawSeen || acc.length, ok: true, error: "partial" });
          await env.BOARD.delete("parseacc");
          await env.BOARD.delete("raw:" + p.company);
        } else if (p.id) {
          await env.BOARD.delete("raw:" + p.id);
        }
      } catch (e) { /* never block the queue on cleanup */ }
    }
  }
  let job = null;
  if (!meta.parse) {
    if (!meta.queue.length) {
      if (!meta.lastCycleAt || now - meta.lastCycleAt >= CYCLE_MS) await enqueueCycle(env, meta);
      else {
        await kvPut(env, "meta", meta);
        return { ok: true, skipped: "fresh" };
      }
    }
    // Take the unit off the queue BEFORE running it and persist that, so a unit
    // that kills the isolate (CPU/memory) is skipped next tick instead of retried forever.
    job = meta.queue.shift();
  }
  meta.lockUntil = now + LOCK_MS;
  await kvPut(env, "meta", meta);

  try {
    if (meta.parse) {
      const r = await continueParse(env, meta);
      meta.lockUntil = 0;
      await kvPut(env, "meta", meta);
      return r;
    }
    if (!job) {
      meta.lockUntil = 0;
      await kvPut(env, "meta", meta);
      return { ok: true, skipped: "empty" };
    }
    // Huge ATS payloads (one Greenhouse board is tens of MB) used to hang this
    // unit until the isolate was killed, so the queue never advanced and the
    // public snapshot was not rebuilt. Time out and move on; runRegBatch also
    // caps download size.
    let result;
    try {
      const limitMs = (job && job.kind === "rebuild") ? 120000 : 55000;
      result = await Promise.race([
        runUnit(env, meta, job),
        new Promise((_, rej) => setTimeout(() => rej(new Error("unit timeout")), limitMs)),
      ]);
    } catch (unitErr) {
      meta.lastError = String((unitErr && unitErr.message) || unitErr).slice(0, 200);
      result = { ok: false, error: meta.lastError, skippedUnit: job && job.kind };
    }
    meta.lockUntil = 0;
    if (result && result.ok) meta.lastError = null;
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
    await env.BOARD.put("raw:" + unit.company, text, { expirationTtl: RAW_TTL_S });
    await kvPut(env, "parseacc", []);
    meta.parse = { kind: "ats-json", type: unit.type, company: unit.company, token: unit.token, offset: 0, startedAt: Date.now(), ticks: 0 };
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
    // The accumulator lives in its own KV key (not in meta) and is capped, so meta
    // stays small and every tick stays cheap. commitSource keeps the newest 200 anyway.
    const prevAcc = (await kvJson(env, "parseacc", [])) || [];
    const acc = capNewest(dedupeJobs(prevAcc.concat(parsed)), PARSE_ACC_CAP);
    p.rawSeen = (p.rawSeen || 0) + slice.jobs.length;
    p.offset = slice.nextOffset;
    if (slice.done) {
      await commitSource(env, sourceKey("ats", p.company), p.company, acc, { type: p.type, token: p.token, raw: p.rawSeen, ok: true });
      meta.parse = null;
      await env.BOARD.delete("raw:" + p.company);
      await env.BOARD.delete("parseacc");
      return { ok: true, company: p.company, jobs: acc.length, done: true };
    }
    await kvPut(env, "parseacc", acc);
    return { ok: true, company: p.company, progress: p.offset, acc: acc.length };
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
    await env.BOARD.put("raw:" + id, text, { expirationTtl: RAW_TTL_S });
    meta.parse = { kind: "rss", id, offset: 0, acc: [], startedAt: Date.now(), ticks: 0 };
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
      const { text } = await fetchText(url, { maxBytes: 1500000, timeoutMs: 12000 });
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
  try {
    const status = await kvJson(env, "status", {});
    for (const c of slice) {
      const slug = c.slug || companySlug(c.name);
      const rec = pack.companies[slug];
      if (!rec || rec.updatedAt !== nowIso) continue;
      const live = (rec.jobs || []).filter((j) => j.status === "open").length;
      status[c.name] = { ok: true, updatedAt: nowIso, live, archive: (rec.jobs || []).length, raw: (rec.info && rec.info.raw) || live, type: c.type, error: "", pack: key };
    }
    await kvPut(env, "status", status);
  } catch (e) { /* status is cosmetic; never fail the batch */ }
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
  // jobs:manual holds hand-added listings (DRV Staffing confidential searches). First so they lead hub lists.
  const keys = ["jobs:manual", "jobs:core", "jobs:agg"];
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
  const keys = await listPackKeys(env);
  const status = await kvJson(env, "status", {});
  let open = [];
  const companies = {};
  const allForSitemap = [];
  let loaded = 0;
  const ingest = (key, pack) => {
    if (!pack || !pack.companies) return;
    loaded++;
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
          id: j.id, publishedAt: j.publishedAt || "", firstSeen: j.firstSeen || "", closedAt: j.closedAt || null,
          level: j.level || "", type: j.type || "", sourceKind: j.sourceKind || "",
          ...(j.salMin || j.salMax ? { salMin: j.salMin || null, salMax: j.salMax || null, salText: j.salText || "" } : {}),
        });
      }
    }
  };
  for (const key of keys) {
    const pack = await kvJson(env, key, null);
    ingest(key, pack);
  }
  if (!loaded) {
    for (const bucket of Object.keys(status)) {
      const arch = await kvJson(env, "archive:" + bucket, []);
      if (!arch || !arch.length) continue;
      ingest("archive:" + bucket, { companies: { [companySlug(bucket)]: { name: bucket, jobs: arch, info: status[bucket] || {} } } });
    }
  }
  open = dedupeJobs(sortNewest(open));
  const stats = catalogStats(allForSitemap);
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
    count: stats.totalOpen,
    listed: open.length,
    totalOpen: stats.totalOpen,
    totalCompanies: stats.totalCompanies,
    totalRemote: stats.totalRemote,
    jobs: open.map(slimSnapshotJob),
    feeds: status,
    note: note || {},
  };
  await kvPut(env, "snapshot", snap);
  await env.BOARD.put("snapGen", snap.generatedAt);
  try {
    // Compact "new in the last 72h" list for the email job alerts (one extra KV write per refresh cycle).
    await kvPut(env, "alertfeed", buildAlertFeed(open, snap.generatedAt));
  } catch (e) { /* alerts must never break the refresh pipeline */ }
  const companyList = Object.values(companies).sort((a, b) => a.company.localeCompare(b.company));
  await kvPut(env, "catalog", { generatedAt: snap.generatedAt, generatedAtEt: snap.generatedAtEt, companies: companyList, jobs: allForSitemap });
  const lastmod = snap.generatedAt.slice(0, 10);
  const landing = openLandingJobs(allForSitemap, snap.jobs || []);
  let plan = null;
  try { plan = await hubPlan(env, landing); } catch (e) { plan = null; }
  await writeSitemaps(env, lastmod, companyList, allForSitemap, landing, plan);
  try {
    await writeHttpIndexes(env, snap, companyList, allForSitemap, { plan });
  } catch (e) {
    console.log("http indexes failed " + String((e && e.message) || e).slice(0, 80).replace(/[^\w :.-]/g, ""));
  }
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

async function renderFundedHiringLive(env) {
  try {
    const [kvData, companyIndex, sm] = await Promise.all([
      kvJson(env, FUNDED_DATA_KEY, null),
      kvJsonCached(env, "companyIndex", {}),
      kvJsonCached(env, "siteMeta", null),
    ]);
    const data = mergeFundedData(kvData);
    const slugs = [...new Set([...(data.seriesA || []), ...(data.formD || [])].map((r) => r.slug).filter(Boolean))];
    const shardKeys = [...new Set(slugs.map((s) => jobShardKey(s)))];
    const shards = await Promise.all(shardKeys.map((k) => kvJsonCached(env, k, [])));
    const want = new Set(slugs);
    const jobs = [];
    for (const arr of shards) {
      for (const j of arr || []) {
        const cs = j.companySlug || companySlug(j.company);
        if (want.has(cs)) jobs.push({ ...j, companySlug: cs });
      }
    }
    return renderFundedHiringPage(jobs, data, (sm && sm.generatedAtEt) || "");
  } catch (e) {
    console.log("funded page " + String((e && e.message) || e).slice(0, 80).replace(/[^\w :.-]/g, ""));
    return null;
  }
}

async function handlePages(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  // Funded-and-hiring blog page is rendered per request from the job shards of the
  // listed companies plus the funding records in KV, so it never depends on the
  // background prerender finishing.
  if (path === FUNDED_PAGE_PATH) {
    const html = await renderFundedHiringLive(env);
    if (html) return new Response(html, { headers: HTML_HEADERS });
  }

  const pre = await env.BOARD.get("page:" + path);
  if (pre) return new Response(pre, { headers: HTML_HEADERS });

  if (path === "/stats.json") {
    const sm = await kvJson(env, "siteMeta", null) || {};
    return new Response(JSON.stringify({
      generatedAt: sm.generatedAt || null,
      generatedAtEt: sm.generatedAtEt || "",
      count: sm.totalOpen || sm.count || 0,
      listed: sm.listed || 0,
      totalOpen: sm.totalOpen || sm.count || 0,
      totalCompanies: sm.totalCompanies || 0,
      totalRemote: sm.totalRemote || 0,
    }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }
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
  const smf = path.match(/^\/(sitemap-[a-z0-9-]+\.xml)$/);
  if (smf) {
    const xml = await env.BOARD.get("sitemapfile:" + smf[1]);
    if (!xml) return new Response("Not found", { status: 404 });
    return new Response(xml, { headers: XML_HEADERS });
  }
  if (path === "/sitemap.xml") {
    const sm = await env.BOARD.get("sitemap") || `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE}/</loc></url></urlset>`;
    return new Response(sm, { headers: XML_HEADERS });
  }
  if (path === "/companies.json") {
    const index = await kvJsonCached(env, "companyIndex", {});
    const rows = Object.values(index || {}).filter((c) => (c.open || 0) > 0)
      .map((c) => ({ slug: c.slug, name: cleanCompany(c.company, c.slug), open: c.open, url: `${SITE}/companies/${c.slug}` }))
      .sort((a, b) => b.open - a.open);
    return new Response(JSON.stringify({ count: rows.length, companies: rows }), { headers: JSON_HEADERS });
  }
  if (path === "/sources") return new Response(renderSourcesPage(), { headers: HTML_HEADERS });

  const siteMeta = await kvJsonCached(env, "siteMeta", null);
  const generatedAtEt = (siteMeta && siteMeta.generatedAtEt) || "";

  if (path === "/companies") {
    const index = await kvJsonCached(env, "companyIndex", {});
    return new Response(renderCompaniesIndex(Object.values(index || {}), generatedAtEt), { headers: HTML_HEADERS });
  }
  const co = path.match(/^\/companies\/([^/]+)$/);
  if (co) {
    const slug = decodeURIComponent(co[1]);
    const index = await kvJsonCached(env, "companyIndex", {});
    const entry = (index || {})[slug];
    if (!entry) return new Response(layout404(), { status: 404, headers: HTML_HEADERS });
    let jobs = await companyDetail(env, slug, entry);
    if (!jobs || !jobs.length) jobs = await jobsFromShard(env, slug);
    jobs = (jobs || []).filter((j) => (j.companySlug || companySlug(j.company)) === slug);
    return new Response(renderCompanyPage(entry.company, jobs, generatedAtEt, { slug }), { headers: PAGE_HEADERS });
  }
  if (path === "/roles") {
    const counts = await kvJsonCached(env, "rolesIndex", {});
    return new Response(renderRolesIndex(counts || {}, generatedAtEt), { headers: HTML_HEADERS });
  }
  const role = path.match(/^\/roles\/([^/]+)$/);
  if (role) {
    const slug = role[1];
    const dept = Object.keys(DEPT_SLUGS).find((k) => DEPT_SLUGS[k] === slug);
    if (!dept) return new Response(layout404(), { status: 404, headers: HTML_HEADERS });
    // Listing HTML should be pre-rendered; this fallback avoids parsing the 4.8MB catalog.
    return new Response(renderRolePage(dept, [], generatedAtEt), { headers: HTML_HEADERS });
  }
  const jobp = path.match(/^\/jobs\/([^/]+)\/([^/]+)$/);
  if (jobp) {
    const cslug = decodeURIComponent(jobp[1]);
    const jslug = decodeURIComponent(jobp[2]);
    const index = await kvJsonCached(env, "companyIndex", {});
    const entry = (index || {})[cslug];
    let jobs = entry ? await companyDetail(env, cslug, entry) : [];
    let job = (jobs || []).find((j) => j.slug === jslug && ((j.companySlug || companySlug(j.company)) === cslug));
    if (!job) {
      const shard = await jobsFromShard(env, cslug);
      const hit = (shard || []).find((j) => j.slug === jslug);
      if (hit) { job = hit; if (!jobs || !jobs.length) jobs = shard; }
    }
    const simPool = await kvJsonCached(env, "simpool", null);
    const sameCo = (jobs || []).filter((j) => (j.companySlug || companySlug(j.company)) === cslug);
    if (!job) {
      // HARD RULE: job URLs never 404. Unknown/aged-out job slugs get a live
      // "no longer accepting applications" page (noindex) with open alternatives.
      if (!/-[0-9a-z]{6,}$/i.test(jslug) && !entry) return new Response(layout404(), { status: 404, headers: HTML_HEADERS });
      return new Response(renderArchivedJobPage(cslug, jslug, entry && entry.company, sameCo, simPool), { headers: PAGE_HEADERS });
    }
    if (job.status === "open" && entry && !job.lastSeen) job.lastSeen = entry.lastmod;
    const related = similarJobs(job, sameCo, 4);
    return new Response(renderJobPage(job, sameCo, related, { simPool, companyName: entry && entry.company }), { headers: PAGE_HEADERS });
  }

  // Guides, industries, funding, blog, and location listings are pre-rendered into page:* keys.
  // If a key is missing (before the first index write), render timestamp-only pages cheaply
  // and avoid parsing the 2.5MB snapshot on the hot path.
  if (path === "/guides") return new Response(renderGuidesIndex(generatedAtEt), { headers: HTML_HEADERS });
  if (path === "/guides/startup-equity-and-stock-options") return new Response(renderEquityGuide(generatedAtEt), { headers: HTML_HEADERS });
  if (path === "/blog") return new Response(renderBlogIndex(generatedAtEt), { headers: HTML_HEADERS });
  return null;
}

async function jobsFromShard(env, cslug) {
  const arr = await kvJsonCached(env, jobShardKey(cslug), []);
  return (arr || []).filter((j) => (j.companySlug || companySlug(j.company)) === cslug);
}

function layout404() {
  return `<!doctype html><html lang="en-US"><head><meta charset="utf-8"><title>Not found — Startup Jobs USA</title><meta name="robots" content="noindex"></head><body><p>That job or page is not in the archive. <a href="/">Back to Startup Jobs USA</a>.</p></body></html>`;
}


// Amplitude (Dec 7, 2026): add the self-hosted Amplitude script to every HTML page, including pages served from the edge cache.
const AMP_TAG = '<script src="/amplitude.js" defer></script>';
function ampInject(res) {
  try {
    if (!res || res.status !== 200 || !/text\/html/i.test(res.headers.get("content-type") || "")) return res;
    let seen = false;
    return new HTMLRewriter()
      .on('script[src="/amplitude.js"]', { element() { seen = true; } })
      .on("head", { element(e) { e.onEndTag((end) => { if (!seen) end.before(AMP_TAG, { html: true }); }); } })
      .transform(res);
  } catch (e) { return res; }
}

const __siteDefault = {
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
      if (path === "/funnel.js") {
        return new Response(FUNNEL_JS, { status: 200, headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=300" } });
      }
      // Google Search Console account-level HTML file must be served at this exact URL (200, no .html rewrite).
      if (path === "/" + INDEXNOW_KEY + ".txt" || path === "/" + INDEXNOW_KEY_OLD + ".txt") {
        return new Response(path.slice(1, -4), { status: 200, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
      }
      if (path === "/googlea5fec50d95725a24.html") {
        return new Response("google-site-verification: googlea5fec50d95725a24.html\n", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
        });
      }

      const useCache = canUseEdgeCache(request, path);
      if (useCache) {
        try {
          const hit = await caches.default.match(cacheRequest(url));
          if (hit) {
            if (path === "/" || path === "/stats.json" || path === "/sitemap.xml" || path === "/locations" || path === "/companies" || path.startsWith("/blog")) {
              ctx.waitUntil(ensureHttpIndexes(env).catch((e) => console.log("ensureHttpIndexes " + String((e && e.message) || e).slice(0, 80).replace(/[^\w :.-]/g, ""))));
            }
            const headers = new Headers(hit.headers);
            headers.set("x-startboard-cache", "hit");
            return ampInject(new Response(hit.body, { status: hit.status, headers }));
          }
        } catch (e) { /* Cache API may be unavailable on workers.dev */ }
      }

      const respond = async () => {
        if (path === "/stats.json" || path === "/snapshot.json" || path === "/jobs.json" || path === "/salaries.json" || path === "/sitemap.xml" || path.startsWith("/sitemap-") || path.startsWith("/companies") || path.startsWith("/roles") || path.startsWith("/jobs/") || path === "/sources" || path.startsWith("/guides") || path.startsWith("/industries") || path.startsWith("/funding") || path.startsWith("/blog") || path.startsWith("/locations")) {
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
        const assetRequest = request;
        if ((path === "/" || path === "") && request.method === "GET") {
          let home = await env.ASSETS.fetch(assetRequest);
          if (home.status === 200) {
            try { home = await homeWithData(env, home); } catch (e) { console.log("home ssr " + String((e && e.message) || e).slice(0, 80).replace(/[^\w :.-]/g, "")); }
          }
          return alertsEnabled(env) ? injectHomeLink(home) : home;
        }
        return env.ASSETS.fetch(assetRequest);
      };

      const res = await respond();
      if (path === "/" || path === "/stats.json" || path === "/sitemap.xml" || path === "/locations" || path === "/companies" || path.startsWith("/blog")) {
        ctx.waitUntil(ensureHttpIndexes(env).catch((e) => console.log("ensureHttpIndexes " + String((e && e.message) || e).slice(0, 80).replace(/[^\w :.-]/g, ""))));
      }
      if (useCache && res && (res.status === 200 || res.status === 301 || res.status === 404)) {
        try {
          const copy = res.clone();
          const headers = new Headers(copy.headers);
          if (!headers.has("cache-control")) headers.set("cache-control", "public, max-age=120");
          headers.set("x-startboard-cache", "miss");
          const stored = new Response(copy.body, { status: copy.status, headers });
          ctx.waitUntil(caches.default.put(cacheRequest(url), stored).catch(() => {}));
        } catch (e) { /* ignore cache write failures */ }
      }
      return ampInject(res);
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
    ctx.waitUntil(ensureHttpIndexes(env).catch((e) => console.log("ensureHttpIndexes " + String((e && e.message) || e).slice(0, 80).replace(/[^\w :.-]/g, ""))));
    ctx.waitUntil(refreshFormD(env).catch((e) => console.log("formd refresh " + String((e && e.message) || e).slice(0, 80).replace(/[^\w :.-]/g, ""))));
    ctx.waitUntil(Promise.resolve(result));
  },
};

// Referral / sign-up reward layer (Dec 12, 2026). Off unless the REFDB binding exists; rewards only show while REWARDS_OFF="false".
export default withReferral(__siteDefault);
