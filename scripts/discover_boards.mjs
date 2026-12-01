/**
 * Discover early-stage startup ATS boards from allowed public sources,
 * verify each official board returns real USA jobs, and write a registry.
 *
 * Allowed inputs:
 *  - Hacker News "Who is hiring" via the official Algolia API
 *  - Official public ATS JSON endpoints (Greenhouse, Ashby, Lever, Workable,
 *    SmartRecruiters, Recruitee, BambooHR, Teamtailor, Breezy, Pinpoint,
 *    Rippling, Gem)
 * Not used: LinkedIn/Wellfound/Indeed/Glassdoor/Crunchbase scrapes,
 * api.ycombinator.com (robots.txt Disallow: /), yc-oss (no license),
 * Product Hunt (auth required), SEC Form D (no careers URLs).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  UA, atsUrl, parseAts, countAtsRaw, extractAtsTokens, companySlug, isoDate, formatEt,
} from "../src/board.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "data");
const CONCURRENCY = 6;
const TIMEOUT_MS = 8000;
const HN_THREADS = 36;
const HN_PAGES_PER_THREAD = 6;

const SKIP_HOSTS = new Set([
  "news.ycombinator.com", "www.ycombinator.com", "linkedin.com", "www.linkedin.com",
  "indeed.com", "www.indeed.com", "glassdoor.com", "www.glassdoor.com",
  "wellfound.com", "www.wellfound.com", "angel.co", "www.angel.co",
  "crunchbase.com", "www.crunchbase.com", "twitter.com", "x.com", "www.twitter.com",
  "facebook.com", "www.facebook.com", "instagram.com", "github.com", "www.github.com",
  "youtu.be", "youtube.com", "www.youtube.com",
]);

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function get(url, { json = true, timeout = TIMEOUT_MS } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json, text/html, */*" },
      signal: ctrl.signal,
      redirect: "follow",
    });
    const text = await res.text();
    let data = null;
    if (json) {
      try { data = JSON.parse(text); } catch { data = null; }
    }
    return { ok: res.ok, status: res.status, text, data, url };
  } catch (err) {
    return { ok: false, status: 0, text: "", data: null, url, error: String(err && err.message || err) };
  } finally {
    clearTimeout(t);
  }
}

async function mapPool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

function titleCaseToken(token) {
  return String(token || "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim() || token;
}

async function fetchHnThreads() {
  const threads = [];
  for (let page = 0; page < 11 && threads.length < HN_THREADS + 5; page++) {
    const url = `https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=50&page=${page}`;
    const { data, ok } = await get(url);
    if (!ok || !data) break;
    for (const h of data.hits || []) {
      const title = h.title || "";
      if (!/Ask HN: Who is hiring\?/i.test(title)) continue;
      if (/want to be hired|freelancer/i.test(title)) continue;
      threads.push({ id: h.objectID, title, createdAt: h.created_at });
    }
    await sleep(120);
  }
  // unique, newest first
  const seen = new Set();
  const uniq = [];
  for (const t of threads) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    uniq.push(t);
  }
  return uniq.slice(0, HN_THREADS);
}

async function fetchHnComments(storyId) {
  const hits = [];
  for (let page = 0; page < HN_PAGES_PER_THREAD; page++) {
    const url = `https://hn.algolia.com/api/v1/search_by_date?tags=comment,story_${storyId}&hitsPerPage=100&page=${page}`;
    const { data, ok } = await get(url);
    if (!ok || !data) break;
    hits.push(...(data.hits || []));
    if (page + 1 >= (data.nbPages || 1)) break;
    await sleep(80);
  }
  return hits;
}

function companyFromComment(hit) {
  const raw = String(hit.comment_text || "");
  const text = raw.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x2F;/g, "/").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  const first = (raw.replace(/<p>/g, "\n").replace(/<[^>]+>/g, " ").split(/\n/)[0] || "").replace(/&amp;/g, "&").trim();
  const parts = first.split(/\s*\|\s*/);
  let company = "";
  if (parts.length >= 2) company = parts[0].replace(/\s*\(.*$/, "").trim();
  else {
    const m = first.match(/^([^,:|—–-]{2,60})\s*[:—–-]\s+/);
    if (m) company = m[1].trim();
  }
  if (company.length > 60) company = "";
  const ats = extractAtsTokens(`${raw} ${hit.story_url || ""}`);
  const urls = [];
  const hrefRe = /https?:\/\/[^\s"'<>]+/gi;
  const blob = `${raw} ${hit.story_url || ""}`.replace(/&#x2F;/g, "/").replace(/&amp;/g, "&");
  let m;
  while ((m = hrefRe.exec(blob))) {
    try {
      const u = new URL(m[0].replace(/[),.;]+$/, ""));
      if (SKIP_HOSTS.has(u.hostname.toLowerCase())) continue;
      urls.push(u.toString());
    } catch { /* ignore */ }
  }
  const yc = (text.match(/\bYC\s*[WSFP]\d{2}\b/i) || [])[0];
  const seed = (text.match(/\b(pre-seed|seed|Series\s+[A-F]\+?)\b/i) || [])[0];
  const stage = yc ? yc.toUpperCase().replace(/\s+/g, " ") : (seed || null);
  return { company, ats, urls, stage, objectID: hit.objectID };
}

async function probeBoard(type, token, company) {
  const url = atsUrl(type, token);
  if (!url) return null;
  const { ok, status, data, text } = await get(url);
  if (!ok || !data) return { type, token, company, ok: false, status, reason: status ? "http " + status : "no json" };
  const raw = countAtsRaw(type, data);
  // A 200 JSON body with a jobs array (even empty) is a real board; we only
  // keep boards that have at least one USA (or remote-US) role.
  const jobs = parseAts(type, company, data);
  return { type, token, company, ok: true, status, raw, usa: jobs.length, jobs, bytes: (text || "").length };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const log = [];
  const say = (m) => { console.log(m); log.push(m); };

  say("Fetching HN Who is hiring threads…");
  const threads = await fetchHnThreads();
  say(`Threads: ${threads.length} (newest ${threads[0] && threads[0].title})`);

  const tokenMap = new Map(); // type:token -> {type,token,company,stage,from}
  let comments = 0;
  for (const th of threads) {
    const hits = await fetchHnComments(th.id);
    comments += hits.length;
    for (const h of hits) {
      const info = companyFromComment(h);
      for (const t of info.ats) {
        const key = t.type + ":" + t.token.toLowerCase();
        const rec = tokenMap.get(key) || { type: t.type, token: t.token.toLowerCase(), company: "", stage: null, from: "hn:" + th.id, hits: 0 };
        rec.hits++;
        if (info.company && (!rec.company || rec.company.length < info.company.length && info.company.length < 48)) {
          rec.company = info.company;
        }
        if (info.stage && !rec.stage) rec.stage = info.stage;
        tokenMap.set(key, rec);
      }
    }
    say(`  ${th.title}: ${hits.length} comments, unique boards so far ${tokenMap.size}`);
  }
  say(`Comments scanned: ${comments}. Unique ATS tokens: ${tokenMap.size}`);

  const cands = [...tokenMap.values()].map((c) => ({
    ...c,
    company: c.company || titleCaseToken(c.token),
  }));
  // Prefer more frequently mentioned boards
  cands.sort((a, b) => b.hits - a.hits);

  say(`Probing ${cands.length} official ATS endpoints…`);
  let probed = 0;
  const results = await mapPool(cands, CONCURRENCY, async (c) => {
    const r = await probeBoard(c.type, c.token, c.company);
    probed++;
    if (probed % 25 === 0) say(`  probed ${probed}/${cands.length}`);
    if (!r) return { ...c, verified: false, reason: "no url" };
    return { ...c, ...r, verified: !!(r.ok && r.usa > 0) };
  });

  const verified = results.filter((r) => r.verified);
  const emptyOk = results.filter((r) => r.ok && r.usa === 0);
  const failed = results.filter((r) => !r.ok);

  // Dedupe companies by slug, keep the board with more USA jobs
  const bySlug = new Map();
  for (const r of verified) {
    const slug = companySlug(r.company);
    const prev = bySlug.get(slug);
    if (!prev || r.usa > prev.usa) bySlug.set(slug, r);
  }
  const companies = [...bySlug.values()].sort((a, b) => a.company.localeCompare(b.company));

  const now = isoDate();
  const registry = {
    generatedAt: now,
    generatedAtEt: formatEt(),
    source: "Hacker News Who is hiring (official Algolia API) + verified official ATS JSON feeds",
    threads: threads.map((t) => ({ id: t.id, title: t.title, createdAt: t.createdAt })),
    stats: {
      threads: threads.length,
      comments,
      tokens: cands.length,
      verifiedCompanies: companies.length,
      verifiedUsaJobs: companies.reduce((n, c) => n + c.usa, 0),
      emptyBoards: emptyOk.length,
      failedProbes: failed.length,
    },
    companies: companies.map((c, i) => ({
      name: c.company,
      slug: companySlug(c.company),
      type: c.type,
      token: c.token,
      stage: c.stage || null,
      source: "Hacker News",
      usaJobs: c.usa,
      rawJobs: c.raw,
      batchId: Math.floor(i / 40),
      verifiedAt: now,
    })),
  };

  const jobsSeed = {};
  for (const c of companies) {
    const dated = (c.jobs || []).map((j) => ({
      ...j,
      stage: j.stage || c.stage || null,
      status: "open",
      firstSeen: now,
      lastSeen: now,
      closedAt: null,
    }));
    jobsSeed[companySlug(c.company)] = { name: c.company, type: c.type, token: c.token, jobs: dated, info: { type: c.type, token: c.token, raw: c.raw, ok: true } };
  }

  fs.writeFileSync(path.join(OUT_DIR, "registry.json"), JSON.stringify(registry, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, "jobs-seed.json"), JSON.stringify(jobsSeed));
  fs.writeFileSync(path.join(OUT_DIR, "discover-log.txt"), log.join("\n") + "\n");
  say(`WROTE registry: ${companies.length} companies, ${registry.stats.verifiedUsaJobs} USA jobs`);
  say(`Empty boards (valid, no USA roles): ${emptyOk.length}. Failed probes: ${failed.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
