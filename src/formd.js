// SEC EDGAR Form D refresh for the funded-and-hiring page.
// Free public data, no API key. SEC fair access asks for a declared User-Agent
// with contact info and at most 10 requests per second.
import { FUNDED_DATA_KEY, FUNDED_SEED } from "./funded.js";

const SEC_UA = "Startup Jobs USA research contact@startupjobsusa.com";
const REFRESH_EVERY_MS = 20 * 3600 * 1000;
const MAX_DAYS_PER_RUN = 4;
const MAX_FILINGS_PER_RUN = 12;

const LEGAL_SUFFIX = /\s+(inc|incorporated|corp|corporation|co|llc|ltd|lp|l p|pbc)$/;
const FUND_WORDS = /\b(fund|funds|partners|capital|ventures|spv|holdings|trust|lp)\b/;

export function normName(n) {
  let s = String(n || "").toLowerCase().replace(/&/g, " and ").replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim();
  let prev = null;
  while (prev !== s) { prev = s; s = s.replace(LEGAL_SUFFIX, "").trim(); }
  return s;
}

function stripLabsAi(s) {
  return s.replace(/\s+(labs|ai)$/, "").trim();
}

export function buildNameIndex(companyIndex) {
  const groups = new Map();
  for (const c of Object.values(companyIndex || {})) {
    if (!c || !c.slug || !((c.open || 0) > 0)) continue;
    const k = normName(c.company);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, new Set());
    groups.get(k).add(c.slug);
  }
  return groups;
}

export function matchIssuer(issuerName, groups) {
  const raw = String(issuerName || "");
  if (FUND_WORDS.test(raw.toLowerCase())) return null;
  const k = normName(raw);
  let g = groups.get(k);
  if (g && g.size === 1) return [...g][0];
  if (g && g.size > 1) return null;
  const k2 = stripLabsAi(k);
  if (k2 !== k) {
    g = groups.get(k2);
    if (g && g.size === 1) return [...g][0];
  }
  return null;
}

export function parseFormIndex(text) {
  const out = [];
  for (const line of String(text || "").split("\n")) {
    if (!(line.startsWith("D ") || line.startsWith("D/A "))) continue;
    const m = line.match(/^(D\/A|D)\s{2,}(.+?)\s{2,}(\d+)\s+(\d{8})\s+(edgar\/\S+\.txt)/);
    if (!m) continue;
    out.push({ form: m[1], name: m[2].trim(), cik: m[3], date: m[4], path: m[5] });
  }
  return out;
}

function tag(xml, name) {
  const m = xml.match(new RegExp("<" + name + ">([\\s\\S]*?)</" + name + ">"));
  if (!m) return "";
  const v = m[1];
  const v2 = v.match(/<value>([\s\S]*?)<\/value>/);
  return (v2 ? v2[1] : v).trim();
}

export function parseFormD(text) {
  const xml = String(text || "");
  const sold = tag(xml, "totalAmountSold");
  const inv = tag(xml, "totalNumberAlreadyInvested");
  return {
    issuer: tag(xml, "entityName"),
    industry: tag(xml, "industryGroupType"),
    equity: tag(xml, "isEquityType") === "true",
    firstSale: tag(xml, "dateOfFirstSale"),
    sold: /^\d+$/.test(sold) ? Number(sold) : null,
    investors: /^\d+$/.test(inv) ? Number(inv) : null,
  };
}

function ymd(d) {
  return d.toISOString().slice(0, 10);
}
function quarter(d) {
  return Math.floor(d.getUTCMonth() / 3) + 1;
}
function addDays(s, n) {
  const d = new Date(s + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}

async function secGet(url) {
  const res = await fetch(url, { headers: { "user-agent": SEC_UA, "accept-encoding": "gzip, deflate" } });
  if (res.status === 404 || res.status === 403) return { status: res.status, text: "" };
  if (!res.ok) throw new Error("sec " + res.status);
  return { status: res.status, text: await res.text() };
}

function monthsBetween(a, b) {
  const da = new Date(a + "T00:00:00Z"), db = new Date(b + "T00:00:00Z");
  return (db - da) / (30.44 * 86400 * 1000);
}

// Runs at most about once a day from the main cron. Returns a small status object.
export async function refreshFormD(env, opts = {}) {
  const now = Date.now();
  const state = (await env.BOARD.get(FUNDED_DATA_KEY, "json")) || {};
  if (!opts.force && state.lastRunAt && now - state.lastRunAt < REFRESH_EVERY_MS) return { skipped: "recent" };
  const companyIndex = (await env.BOARD.get("companyIndex", "json")) || {};
  const groups = buildNameIndex(companyIndex);
  if (!groups.size) return { skipped: "no companies" };

  const today = ymd(new Date(now));
  let cursor = state.edgarCheckedThrough || "2026-12-04";
  const records = Array.isArray(state.formD) ? state.formD.slice() : [];
  const bySlug = new Map(records.map((r) => [r.slug, r]));
  const seriesSlugs = new Set(FUNDED_SEED.seriesA.map((r) => r.slug));
  let days = 0, filings = 0, added = 0;
  const notes = [];

  while (days < MAX_DAYS_PER_RUN && filings < MAX_FILINGS_PER_RUN) {
    const next = addDays(cursor, 1);
    const nextStr = ymd(next);
    if (nextStr > today) break;
    const dow = next.getUTCDay();
    if (dow === 0 || dow === 6) { cursor = nextStr; continue; }
    const url = `https://www.sec.gov/Archives/edgar/daily-index/${next.getUTCFullYear()}/QTR${quarter(next)}/form.${nextStr.replace(/-/g, "")}.idx`;
    const idx = await secGet(url);
    if (!idx.text) {
      // Index not published yet (holiday or not yet posted). Stop; retry next run
      // unless the day is more than 5 days old.
      if ((Date.parse(today) - Date.parse(nextStr)) / 86400000 > 5) { cursor = nextStr; days++; continue; }
      notes.push("index unavailable " + nextStr);
      break;
    }
    const rows = parseFormIndex(idx.text);
    for (const row of rows) {
      if (filings >= MAX_FILINGS_PER_RUN) { notes.push("filing cap"); break; }
      // Amendments (D/A) restate an earlier offering, so they are not treated as new funding.
      if (row.form !== "D") continue;
      const slug = matchIssuer(row.name, groups);
      if (!slug || seriesSlugs.has(slug)) continue;
      const filed = `${row.date.slice(0, 4)}-${row.date.slice(4, 6)}-${row.date.slice(6, 8)}`;
      const cur = bySlug.get(slug);
      if (cur && String(cur.filed) > filed) continue;
      if (cur && cur.path === row.path) continue;
      filings++;
      const doc = await secGet("https://www.sec.gov/Archives/" + row.path);
      if (!doc.text) continue;
      const f = parseFormD(doc.text);
      if (!f.equity) continue;
      if (/pooled/i.test(f.industry)) continue;
      if (normName(f.issuer) !== normName(row.name)) continue;
      // Keep only recent offerings: first sale within 12 months of the filing.
      if (f.firstSale && monthsBetween(f.firstSale, filed) > 12) continue;
      const rec = {
        slug, name: (companyIndex[slug] && companyIndex[slug].company) || slug, issuer: f.issuer, form: row.form,
        filed, firstSale: f.firstSale || "", sold: f.sold, investors: f.investors, path: row.path, auto: true,
      };
      if (cur && cur.summary) rec.summary = cur.summary;
      bySlug.set(slug, rec);
      added++;
    }
    if (notes.includes("filing cap")) break;
    cursor = nextStr;
    days++;
  }

  const out = { ...state, v: 1, formD: [...bySlug.values()], edgarCheckedThrough: cursor, lastRunAt: now };
  await env.BOARD.put(FUNDED_DATA_KEY, JSON.stringify(out));
  return { days, filings, added, edgarCheckedThrough: cursor, notes };
}
