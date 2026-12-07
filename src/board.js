export const SITE = "https://startupjobsusa.com";
export const CANONICAL_HOST = "startupjobsusa.com";
export const REDIRECT_HOSTS = new Set([
  "www.startupjobsusa.com",
  "startup-job-board.daniel-c52.workers.dev",
]);
export const UA = "StartboardUSA/1.0 (USA job board; official feeds + attribution; https://startupjobsusa.com)";

export const MAX_ARCHIVE = 8000;
export const MAX_PER_COMPANY = 1000;
export const RETAIN_DAYS = 365;
export const MAX_SCAN = 450000;
export const MAX_LIVE_PER_SOURCE = 60;
export const MAX_SNAPSHOT = 2500;
export const SNAPSHOT_CAP_CORE = 25;
export const SNAPSHOT_CAP_SMALL = 8;
export const SNAPSHOT_CAP_AGG = 40;
export const KV_BATCH_SIZE = 40;
export const TICK_COMPANIES = 10;
export const CYCLE_MS = 6 * 60 * 60 * 1000;
export const LOCK_MS = 3 * 60 * 1000;

/** Core employer ATS boards (official Greenhouse / Ashby posting APIs). */
export const CORE_FEEDS = [
  { type: "greenhouse", token: "stripe", company: "Stripe", stage: null },
  { type: "ashby", token: "notion", company: "Notion", stage: null },
  { type: "greenhouse", token: "airtable", company: "Airtable", stage: null },
  { type: "greenhouse", token: "discord", company: "Discord", stage: null },
  { type: "ashby", token: "openai", company: "OpenAI", stage: null },
  { type: "greenhouse", token: "anthropic", company: "Anthropic", stage: null },
  { type: "ashby", token: "ramp", company: "Ramp", stage: null },
  { type: "ashby", token: "linear", company: "Linear", stage: null },
  { type: "ashby", token: "perplexity", company: "Perplexity", stage: null },
  { type: "ashby", token: "harvey", company: "Harvey", stage: null },
  { type: "greenhouse", token: "mercury", company: "Mercury", stage: null },
  { type: "greenhouse", token: "gusto", company: "Gusto", stage: null },
];

export const CORE_NAMES = new Set(CORE_FEEDS.map((f) => f.company));

/** Aggregator / community feeds whose terms allow reuse with attribution. */
export const AGGREGATORS = [
  { id: "hn", name: "Hacker News", minIntervalMs: CYCLE_MS },
  { id: "remotive", name: "Remotive", minIntervalMs: 12 * 60 * 60 * 1000 },
  { id: "remoteok", name: "Remote OK", minIntervalMs: CYCLE_MS },
  { id: "wwr", name: "We Work Remotely", minIntervalMs: CYCLE_MS },
  { id: "himalayas", name: "Himalayas", minIntervalMs: CYCLE_MS },
  { id: "jobicy", name: "Jobicy", minIntervalMs: CYCLE_MS },
];

const US_STATES = ["alabama","alaska","arizona","arkansas","california","colorado","connecticut","delaware","florida","georgia","hawaii","idaho","illinois","indiana","iowa","kansas","kentucky","louisiana","maine","maryland","massachusetts","michigan","minnesota","mississippi","missouri","montana","nebraska","nevada","new hampshire","new jersey","new mexico","new york","north carolina","north dakota","ohio","oklahoma","oregon","pennsylvania","rhode island","south carolina","south dakota","tennessee","texas","utah","vermont","virginia","washington","west virginia","wisconsin","wyoming","district of columbia"];
const US_ABBR = ["al","ak","az","ar","ca","co","ct","de","fl","ga","hi","id","il","in","ia","ks","ky","la","me","md","ma","mi","mn","ms","mo","mt","ne","nv","nh","nj","nm","ny","nc","nd","oh","ok","or","pa","ri","sc","sd","tn","tx","ut","vt","va","wa","wv","wi","wy","dc"];
const US_CITIES = ["new york","nyc","brooklyn","manhattan","san francisco","sf","bay area","silicon valley","oakland","berkeley","palo alto","mountain view","sunnyvale","cupertino","menlo park","redwood city","san jose","san diego","los angeles","seattle","bellevue","redmond","chicago","austin","dallas","houston","boston","cambridge","denver","boulder","miami","atlanta","washington","philadelphia","phoenix","minneapolis","detroit","portland","pittsburgh","nashville","raleigh","durham","charlotte","tampa","orlando","columbus","sacramento","las vegas"];
const NON_US = ["dublin","ireland","london","united kingdom","england","scotland","wales","singapore","bengaluru","bangalore","hyderabad","mumbai","india","chennai","pune","toronto","vancouver","montreal","canada","mexico city","mexico","tokyo","japan","sydney","melbourne","australia","berlin","munich","germany","paris","france","amsterdam","netherlands","europe","european union","emea","apac","hong kong","china","beijing","shanghai","seoul","korea","brazil","sao paulo","tel aviv","israel","zurich","switzerland","barcelona","madrid","spain","lisbon","portugal","warsaw","poland","stockholm","sweden","oslo","norway","copenhagen","denmark","helsinki","finland","dubai","uae","philippines","taiwan","thailand","argentina","colombia","chile","prague","vienna","brussels","belgium","milan","italy","auckland","new zealand","benelux"];
const US_COUNTRIES = new Set(["us","usa","u.s.","u.s.a.","u.s","united states","united states of america","america"]);

export function locText(v) {
  if (!v) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "object") {
    if (v.name) return String(v.name).trim();
    if (v.locationName) return String(v.locationName).trim();
    const addr = v.postalAddress || v.address || {};
    const parts = [addr.addressLocality, addr.addressRegion, addr.addressCountry].filter(Boolean);
    if (parts.length) return parts.join(", ");
  }
  return String(v).trim();
}

function hasUSMarker(s) {
  s = String(s || "").toLowerCase();
  return /\b(usa|u\.s\.a\.?|u\.s\.|united states)\b/.test(s) || /\bus-remote\b|\bremote[^\w]{0,5}us\b|\bus[^\w]{0,5}remote\b/.test(s) || /(^|[,/|(]|\s)us($|[,/|)]|\s)/.test(s) || /usa only/.test(s);
}
function hasUSPlace(s) {
  s = String(s || "").toLowerCase();
  if (US_STATES.some((x) => s.includes(x))) return true;
  if (US_CITIES.some((x) => s.includes(x))) return true;
  return US_ABBR.some((ab) => new RegExp("[,(/|\\s]" + ab + "(\\.|,|\\)|/|\\s|$)").test(s));
}
function hasNonUS(s) {
  s = String(s || "").toLowerCase();
  if (NON_US.some((x) => s.includes(x))) return true;
  return /(^|[^a-z])uk([^a-z]|$)/.test(s);
}

export function isUsJob(location, country, isRemote) {
  const c = String(country || "").trim().toLowerCase();
  const s = String(location || "").trim();
  if (c && (US_COUNTRIES.has(c) || c.startsWith("united states"))) return true;
  if (c && c !== "remote" && c !== "worldwide" && c !== "global" && c !== "anywhere") {
    if (hasUSMarker(s) || hasUSPlace(s)) return true;
    return false;
  }
  if (hasUSMarker(s) || hasUSPlace(s)) return true;
  if (hasNonUS(s)) return false;
  if (isRemote || /\b(remote|anywhere|distributed|work from home|worldwide|global)\b/i.test(s)) return true;
  return false;
}

/** USA or remote roles that do not exclude the US. */
export function isUsOrRemoteUs(location, country, isRemote) {
  const s = String(location || "").trim();
  const c = String(country || "").trim();
  const blob = `${s} ${c}`;
  if (hasNonUS(blob) && !hasUSMarker(blob) && !hasUSPlace(blob) && !/\bunited states\b/i.test(blob) && !/\busa\b/i.test(blob)) {
    // e.g. "Europe Only", "Germany", "BeNeLux" without US
    if (!/\b(worldwide|anywhere|global|remote worldwide)\b/i.test(blob)) return false;
  }
  return isUsJob(s, c, isRemote || /\b(remote|worldwide|anywhere|global)\b/i.test(blob));
}

export function normDept(s) {
  s = String(s || "").toLowerCase();
  if (["engineer","technical","research","developer","scientist","devops","security","sre","infrastructure"].some((k) => s.includes(k))) return "Engineering";
  if (s.includes("design")) return "Design";
  if (s.includes("product")) return "Product";
  if (["sales","account","business development","gtm"].some((k) => s.includes(k))) return "Sales";
  if (["market","content","brand","growth","communications"].some((k) => s.includes(k))) return "Marketing";
  if (["data scientist","data engineer","analytics","analyst","data "].some((k) => s.includes(k))) return "Data";
  return "Operations";
}

export function normLevel(title) {
  const t = String(title || "").toLowerCase();
  if (["director","vp ","vice president","head of","chief ","principal"].some((k) => t.includes(k))) return "Director+";
  if (t.includes("staff") || t.includes("distinguished")) return "Staff";
  if (t.includes("senior") || t.includes("sr.") || t.startsWith("sr ")) return "Senior";
  if (["intern","apprentice","university","campus","new grad"].some((k) => t.includes(k))) return "Intern / New grad";
  if (t.includes("junior") || t.includes("jr.") || t.includes("associate")) return "Junior";
  return "Mid";
}

export function daysFrom(iso) {
  if (!iso) return 0;
  let t = Date.parse(iso);
  if (!t && typeof iso === "number") t = iso > 1e12 ? iso : iso * 1000;
  if (!t) return 0;
  const n = Math.floor((Date.now() - t) / 86400000);
  return n < 0 ? 0 : n;
}

export function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72) || "role";
}

export function companySlug(name) {
  return slugify(name);
}

export function shortHash(s) {
  let h = 2166136261;
  const str = String(s || "");
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function normalizeApplyUrl(u) {
  u = String(u || "").trim();
  try {
    const url = new URL(u);
    for (const k of [...url.searchParams.keys()]) {
      if (/^utm_|^fbclid|^gclid$|^ref$/i.test(k)) url.searchParams.delete(k);
    }
    url.hash = "";
    return url.toString().toLowerCase();
  } catch (e) {
    return u.toLowerCase();
  }
}

export function jobKey(company, applyUrl, title) {
  const u = normalizeApplyUrl(applyUrl);
  if (u) return `${String(company || "").toLowerCase()}|${u}`;
  return `${String(company || "").toLowerCase()}|${String(title || "").trim().toLowerCase()}`;
}

export function makeId(company, applyUrl, title) {
  return shortHash(jobKey(company, applyUrl, title));
}

export function stripHtml(s) {
  return String(s || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export function snippet(s, n = 280) {
  const t = stripHtml(s);
  if (!t) return "";
  return t.length > n ? t.slice(0, n) + "…" : t;
}

export function htmlEscape(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}


export const DESC_HTML_MAX = 8000;
export const SNAPSHOT_DESC_MAX = 280;

/** Sanitize official job HTML for safe rendering. Scripts, forms, and event handlers are dropped. */
export function sanitizeJobHtml(input, max = DESC_HTML_MAX) {
  let s = String(input || "");
  if (!s.trim()) return "";
  s = s
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/?(iframe|object|embed|form|input|button|textarea|select|meta|link|base|svg|math|video|audio)[^>]*>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  const allowed = new Set(["p", "br", "ul", "ol", "li", "strong", "b", "em", "i", "a", "h2", "h3", "h4", "blockquote", "pre", "code"]);
  s = s.replace(/<\/?([a-zA-Z0-9]+)(\s[^>]*)?>/g, (m, tag) => {
    const name = String(tag).toLowerCase();
    const close = m.startsWith("</");
    if (!allowed.has(name)) return "";
    if (name === "br") return "<br>";
    if (close) return "</" + name + ">";
    if (name === "a") {
      const href = (m.match(/href\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
      if (!/^https?:\/\//i.test(href)) return "<span>";
      return `<a href="${htmlEscape(href)}" rel="nofollow noopener noreferrer" target="_blank">`;
    }
    return "<" + name + ">";
  });
  s = s.replace(/(<br>\s*){3,}/g, "<br><br>").replace(/(<p>\s*<\/p>)+/g, "");
  if (s.length > max) s = s.slice(0, max) + "…";
  return s.trim();
}

export function htmlToSafeParagraphs(text) {
  const t = stripHtml(text);
  if (!t) return "";
  return t.split(/\n{2,}/).map((p) => `<p>${htmlEscape(p.trim())}</p>`).join("");
}

/** True when we have a real official description, not the short fallback line. */
export function isSubstantialDesc(htmlOrText) {
  const t = stripHtml(htmlOrText || "");
  if (t.length < 400) return false;
  if (/^listed on /i.test(t) && t.length < 500) return false;
  return true;
}

/**
 * Parse a stated salary into annual USD thousands (salMin / salMax).
 * Returns null unless the source states an annual USD (or clearly annual) figure.
 * Hourly, monthly, weekly, daily, and OTE-only figures are left out (not converted).
 * Non-USD currencies are left out.
 */
export function extractSalary(partial) {
  if (!partial || typeof partial !== "object") return null;
  const fromAshby = salaryFromAshby(partial.compensation || partial);
  if (fromAshby) return fromAshby;
  const currency = String(partial.salaryCurrency || partial.currencyCode || partial.currency || "USD").toUpperCase();
  const period = String(partial.salaryPeriod || partial.interval || "").toLowerCase();
  const minN = firstNumber(partial.salMin || partial.salary_min || partial.salaryMin || partial.minValue);
  const maxN = firstNumber(partial.salMax || partial.salary_max || partial.salaryMax || partial.maxValue);
  if ((minN || maxN) && isAnnualUsdPeriod(period, currency, minN, maxN)) {
    return packSalary(minN, maxN, currency);
  }
  const text = [
    partial.salText, partial.salary, partial.salaryRange, partial.compensationTierSummary,
    partial.scrapeableCompensationSalarySummary,
  ].filter(Boolean).join(" ");
  return salaryFromText(text);
}

function firstNumber(v) {
  if (v == null || v === "") return 0;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function isAnnualUsdPeriod(period, currency, minN, maxN) {
  if (currency && currency !== "USD" && currency !== "US$" && currency !== "$") return false;
  if (period && /hour|hourly|hr\b|month|monthly|mo\b|week|weekly|day|daily|bi-?week/i.test(period)) return false;
  // numeric fields with no period: treat as annual USD only when values look like annual pay (or already in thousands)
  const hi = maxN || minN;
  if (!hi) return false;
  if (hi >= 15 && hi <= 1200 && hi < 10000) {
    // already thousands, e.g. 150 meaning $150k — only accept if a sibling value confirms, else assume dollars if >= 15000 path missed
    // we prefer dollars (>= 15000). If value is 80-1200 it might be thousands already; packSalary handles both.
    return true;
  }
  return hi >= 15000 && hi <= 1000000;
}

function salaryFromAshby(comp) {
  if (!comp || typeof comp !== "object") return null;
  const parts = [];
  const walk = (node) => {
    if (!node) return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (typeof node !== "object") return;
    if (String(node.compensationType || "").toLowerCase() === "salary" || String(node.compensationType || "").toLowerCase() === "base_salary") {
      parts.push(node);
    }
    if (node.components) walk(node.components);
    if (node.summaryComponents) walk(node.summaryComponents);
    if (node.compensationTiers) walk(node.compensationTiers);
  };
  walk(comp);
  if (!parts.length && (comp.minValue || comp.maxValue) && /year|annual|none|^$/i.test(String(comp.interval || ""))) parts.push(comp);
  for (const p of parts) {
    const interval = String(p.interval || "");
    if (interval && !/year|annual|1 year|none|^$/i.test(interval)) continue;
    if (interval && /hour|month|week|day/i.test(interval)) continue;
    const cur = String(p.currencyCode || p.currency || "USD").toUpperCase();
    if (cur && cur !== "USD" && cur !== "US$") continue;
    const packed = packSalary(firstNumber(p.minValue), firstNumber(p.maxValue), "USD");
    if (packed) return packed;
  }
  if (comp.scrapeableCompensationSalarySummary) return salaryFromText(comp.scrapeableCompensationSalarySummary);
  if (comp.compensationTierSummary) return salaryFromText(String(comp.compensationTierSummary).split("•")[0]);
  return null;
}

export function salaryFromText(raw) {
  const s = String(raw || "").replace(/\u00a0/g, " ").replace(/\u2013|\u2014|\u2212/g, "-").trim();
  if (!s) return null;
  if (/\b(ote|on[- ]target)\b/i.test(s) && !/\bsalary\b|\bbase\b/i.test(s)) return null;
  if (/\/\s*(hr|hour|mo|month|week|wk|day)\b/i.test(s) || /\bper\s+(hour|hr|month|week|day)\b/i.test(s) || /\b(hourly|monthly|weekly)\b/i.test(s)) return null;
  if (/\b(eur|gbp|cad|aud|inr|sgd|£|€|C\$|A\$)\b/i.test(s) && !/\bUSD\b|US\$/i.test(s)) return null;
  // $211.4K – $290.6K  or $170k - $200k or 150000-200000
  const re = /\$?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|m)?(?:\s*(?:-|to|–|—)\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|m)?)?/ig;
  let m;
  const hits = [];
  while ((m = re.exec(s)) != null) {
    const a = parseMoneyToken(m[1], m[2]);
    const b = m[3] ? parseMoneyToken(m[3], m[4] || m[2]) : 0;
    if (a || b) hits.push([a, b || a]);
  }
  if (!hits.length) return null;
  // pick the first plausible annual range
  for (const [a, b] of hits) {
    const packed = packSalary(a, b, "USD");
    if (packed) return packed;
  }
  return null;
}

function parseMoneyToken(num, suffix) {
  const n = Number(String(num).replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0) return 0;
  const suf = String(suffix || "").toLowerCase();
  if (suf === "k") return Math.round(n * 1000);
  if (suf === "m") return Math.round(n * 1000000);
  return n;
}

function packSalary(minN, maxN, currency) {
  let min = Number(minN) || 0;
  let max = Number(maxN) || 0;
  if (!min && !max) return null;
  if (min && !max) max = min;
  if (max && !min) min = max;
  if (min > max) { const t = min; min = max; max = t; }
  // values already in thousands (15..1200)
  if (max <= 1200 && min >= 15) {
    min = min * 1000;
    max = max * 1000;
  }
  if (min < 15000 || max > 1000000) return null;
  const salMin = Math.round(min / 1000);
  const salMax = Math.round(max / 1000);
  const salText = salMin === salMax ? `$${salMin}k` : `$${salMin}k – $${salMax}k`;
  return { salMin, salMax, salText, salaryCurrency: currency || "USD" };
}

export function slimSnapshotJob(j) {
  if (!j) return j;
  const out = { ...j };
  delete out.descHtml;
  // Single salary figures are usually scraped from prose (e.g. "401(k)"); keep stated ranges only.
  if (!(Number(out.salMin) > 0 && Number(out.salMax) > Number(out.salMin))) { delete out.salMin; delete out.salMax; delete out.salText; }
  if (out.desc && out.desc.length > SNAPSHOT_DESC_MAX) out.desc = out.desc.slice(0, SNAPSHOT_DESC_MAX) + "…";
  return out;
}


export function formatEt(ts = Date.now()) {
  const d = new Date(ts);
  const label = d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" })
    + " · "
    + d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
  return label + " ET";
}

export function isoDate(ts = Date.now()) {
  return new Date(ts).toISOString();
}

export function atsUrl(type, token) {
  switch (type) {
    case "greenhouse": return `https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`;
    case "ashby": return `https://api.ashbyhq.com/posting-api/job-board/${token}?includeCompensation=true`;
    case "lever": return `https://api.lever.co/v0/postings/${token}?mode=json`;
    case "workable": return `https://apply.workable.com/api/v1/widget/accounts/${token}`;
    case "smartrecruiters": return `https://api.smartrecruiters.com/v1/companies/${token}/postings`;
    case "recruitee": return `https://${token}.recruitee.com/api/offers/`;
    case "bamboohr": return `https://${token}.bamboohr.com/careers/list`;
    case "teamtailor": return `https://${token}.teamtailor.com/jobs.json`;
    case "breezy": return `https://${token}.breezy.hr/json`;
    case "pinpoint": return `https://${token}.pinpointhq.com/postings.json`;
    case "rippling": return `https://api.rippling.com/platform/api/ats/v2/board/${token}/jobs?page=0&pageSize=100`;
    case "gem": return `https://api.gem.com/job_board/v0/${token}/job_posts/`;
    default: return "";
  }
}

export function sourceLabel(type, sourceName) {
  if (sourceName) return sourceName;
  const map = { greenhouse: "Greenhouse", ashby: "Ashby", lever: "Lever", workable: "Workable", smartrecruiters: "SmartRecruiters", recruitee: "Recruitee", bamboohr: "BambooHR", teamtailor: "Teamtailor", breezy: "Breezy", pinpoint: "Pinpoint", rippling: "Rippling", gem: "Gem" };
  return map[type] || type || "Official feed";
}

export function allowsJobPostingSchema(sourceKind) {
  // Only employer ATS postings may carry JobPosting markup. Aggregator terms
  // (Remotive, and similar) forbid sending their listings to Google Jobs.
  return sourceKind === "ats";
}

function workplaceFrom(loc, isRemote, explicit) {
  const e = String(explicit || "").toLowerCase();
  if (e === "remote" || isRemote) return "Remote";
  if (e === "hybrid") return "Hybrid";
  if (e === "onsite" || e === "on-site" || e === "office") return "On-site";
  if (/remote/i.test(loc)) return "Remote";
  if (/hybrid/i.test(loc)) return "Hybrid";
  return loc ? "On-site" : "Hybrid";
}

function officialDesc(company, source, raw) {
  const s = snippet(raw, 280);
  if (s) return s;
  return `Listed on ${source}. Open the official posting for the full description and application.`;
}

export function normalizeJob(partial) {
  const company = String(partial.company || "").trim();
  const title = String(partial.title || "").trim();
  if (!company || !title) return null;
  const applyUrl = String(partial.applyUrl || "").trim();
  const location = String(partial.location || "United States").trim();
  const source = partial.source || "Official feed";
  const sourceKind = partial.sourceKind || "ats";
  const id = makeId(company, applyUrl, title);
  const publishedAt = partial.publishedAt || null;
  const rawDesc = partial.descHtml || partial.desc || "";
  const descHtml = sanitizeJobHtml(rawDesc);
  const pay = extractSalary(partial) || salaryFromText(stripHtml(rawDesc).slice(0, 2000));
  return {
    id,
    slug: `${slugify(title)}-${id.slice(0, 8)}`,
    company,
    companySlug: companySlug(company),
    title,
    location,
    workplace: partial.workplace || workplaceFrom(location, partial.isRemote, partial.workplaceType),
    type: partial.type || "Full-time",
    dept: partial.dept || normDept(`${partial.deptRaw || ""} ${title}`),
    level: partial.level || normLevel(title),
    desc: officialDesc(company, source, rawDesc),
    descHtml: isSubstantialDesc(descHtml) ? descHtml : "",
    salMin: pay ? pay.salMin : (partial.salMin || null),
    salMax: pay ? pay.salMax : (partial.salMax || null),
    salText: pay ? pay.salText : (partial.salText || ""),
    applyUrl,
    publishedAt,
    days: daysFrom(publishedAt),
    isNew: daysFrom(publishedAt) <= 7,
    source,
    sourceKind,
    sourceUrl: partial.sourceUrl || applyUrl,
    stage: partial.stage || null, // only when a source stated it
    status: partial.status || "open",
    firstSeen: partial.firstSeen || null,
    lastSeen: partial.lastSeen || null,
  };
}

function parseGreenhouse(company, data, source) {
  const out = [];
  for (const r of data.jobs || []) {
    if (!r || !r.title) continue;
    const loc = locText(r.location);
    if (!isUsJob(loc, "", /remote/i.test(loc))) continue;
    const deptRaw = (r.departments && r.departments[0] && r.departments[0].name) || "";
    const j = normalizeJob({
      company, title: r.title, location: loc || "United States",
      applyUrl: r.absolute_url || "",
      deptRaw, publishedAt: r.first_published || r.updated_at,
      source, sourceKind: "ats",
      desc: r.content || "",
      descHtml: r.content || "",
    });
    if (j) out.push(j);
  }
  return out;
}

function parseAshby(company, data, source) {
  const out = [];
  for (const r of data.jobs || []) {
    if (!r || !r.title || r.isListed === false) continue;
    const loc = locText(r.locationName || r.location);
    const country = (r.address && r.address.postalAddress && r.address.postalAddress.addressCountry) || "";
    const isRemote = r.isRemote === true || String(r.workplaceType || "").toLowerCase() === "remote";
    if (!isUsJob(loc, country, isRemote)) continue;
    const j = normalizeJob({
      company, title: r.title, location: loc || (isRemote ? "Remote — U.S." : "United States"),
      applyUrl: r.jobUrl || r.applyUrl || "",
      deptRaw: r.department || r.departmentName || r.team || "",
      publishedAt: r.publishedAt, isRemote, workplaceType: r.workplaceType,
      source, sourceKind: "ats",
      desc: r.descriptionHtml || r.descriptionPlain || "",
      descHtml: r.descriptionHtml || r.descriptionPlain || "",
      compensation: r.compensation,
    });
    if (j) out.push(j);
  }
  return out;
}

function parseLever(company, data, source) {
  const list = Array.isArray(data) ? data : [];
  const out = [];
  for (const r of list) {
    if (!r || !r.text) continue;
    const loc = locText((r.categories && r.categories.location) || r.workplaceType);
    const isRemote = /remote/i.test(loc) || String(r.workplaceType || "").toLowerCase() === "remote";
    if (!isUsJob(loc, "", isRemote)) continue;
    const j = normalizeJob({
      company, title: r.text, location: loc || "United States",
      applyUrl: r.hostedUrl || r.applyUrl || "",
      deptRaw: (r.categories && (r.categories.team || r.categories.department)) || "",
      publishedAt: r.createdAt ? new Date(r.createdAt).toISOString() : null,
      isRemote, source, sourceKind: "ats", desc: r.descriptionPlain || r.description || r.descriptionBody || "",
      descHtml: r.description || r.descriptionBody || r.descriptionPlain || "",
    });
    if (j) out.push(j);
  }
  return out;
}

function parseWorkable(company, data, source) {
  const list = (data && data.jobs) || [];
  const out = [];
  for (const r of list) {
    if (!r || !r.title) continue;
    const loc = locText(r.location || (r.city ? `${r.city}, ${r.country || ""}` : r.country));
    const isRemote = r.telecommuting === true || /remote/i.test(loc);
    if (!isUsJob(loc, r.country || "", isRemote)) continue;
    const short = r.shortcode || r.id || "";
    const applyUrl = r.url || (short && data && data.name ? `https://apply.workable.com/${data.shortcode || ""}/j/${short}/` : "") || "";
    const j = normalizeJob({
      company, title: r.title, location: loc || "United States",
      applyUrl, deptRaw: r.department || r.function || "",
      publishedAt: r.published_on || r.created_at, isRemote,
      source, sourceKind: "ats", desc: r.snippet || "",
    });
    if (j) out.push(j);
  }
  return out;
}

function parseSmartRecruiters(company, data, source) {
  const list = (data && data.content) || (data && data.jobs) || [];
  const out = [];
  for (const r of list) {
    const title = r.name || r.title;
    if (!title) continue;
    const locObj = r.location || {};
    const loc = locText(locObj.city ? `${locObj.city}, ${locObj.region || locObj.country || ""}` : locObj.country || locObj);
    const country = locObj.country || "";
    const isRemote = r.remote === true || /remote/i.test(loc);
    if (!isUsJob(loc, country, isRemote)) continue;
    const id = r.id || r.uuid || "";
    const applyUrl = r.ref || r.applyUrl || (id ? `https://jobs.smartrecruiters.com/${encodeURIComponent(company)}/${id}` : "");
    const j = normalizeJob({
      company, title, location: loc || "United States",
      applyUrl, deptRaw: (r.department && r.department.label) || r.function || "",
      publishedAt: r.releasedDate || r.createdOn, isRemote,
      source, sourceKind: "ats", desc: "",
    });
    if (j) out.push(j);
  }
  return out;
}

function locParts(city, region, country) {
  return [city, region, country].filter(Boolean).join(", ");
}

function parseRecruitee(company, data, source) {
  const list = (data && (data.offers || data)) || [];
  const arr = Array.isArray(list) ? list : [];
  const out = [];
  for (const r of arr) {
    if (!r || !r.title) continue;
    const loc = locText(r.location || locParts(r.city, r.state_code || r.state, r.country_code || r.country));
    const isRemote = r.remote || r.remote_region || /remote/i.test(loc);
    if (!isUsJob(loc, r.country_code || r.country || "", isRemote)) continue;
    const j = normalizeJob({
      company, title: r.title, location: loc || "United States",
      applyUrl: r.careers_apply_url || r.careers_url || r.url || "",
      deptRaw: (r.department && (r.department.name || r.department)) || "",
      publishedAt: r.published_at || r.created_at, isRemote,
      source, sourceKind: "ats", desc: r.description || "",
    });
    if (j) out.push(j);
  }
  return out;
}

function parseBamboo(company, data, source) {
  const list = (data && (data.result || data.jobs || data)) || [];
  const arr = Array.isArray(list) ? list : [];
  const out = [];
  const tokenGuess = (source.match(/\((?:BambooHR)\)/) && "") || "";
  for (const r of arr) {
    const title = r.jobOpeningName || r.titleName || r.title;
    if (!title) continue;
    const loc = locText(r.locationLabel || r.location || locParts(r.city, r.state, r.country));
    const isRemote = /remote/i.test(String(r.locationType || loc));
    if (!isUsJob(loc, r.country || "", isRemote)) continue;
    const id = r.id || r.jobOpeningId || "";
    const applyUrl = r.jobOpeningShareUrl || r.url || "";
    const j = normalizeJob({
      company, title, location: loc || "United States",
      applyUrl, deptRaw: r.departmentLabel || r.department || "",
      isRemote, source, sourceKind: "ats", desc: "",
    });
    if (j) out.push(j);
  }
  return out;
}

function parseTeamtailor(company, data, source) {
  const list = (data && (data.items || data.jobs)) || [];
  const out = [];
  for (const r of list) {
    const title = r.title;
    if (!title) continue;
    const jp = r._jobposting || r.job_posting || {};
    const loc = locText((jp.jobLocation && (jp.jobLocation.address && (jp.jobLocation.address.addressLocality || jp.jobLocation.address.addressCountry))) || r.location || "");
    const isRemote = /remote/i.test(loc + " " + (jp.jobLocationType || ""));
    if (!isUsJob(loc, "", isRemote)) continue;
    const j = normalizeJob({
      company, title, location: loc || "United States",
      applyUrl: r.url || "",
      publishedAt: r.date_published || r.published_at,
      isRemote, source, sourceKind: "ats", desc: r.content_text || r.content_html || "",
    });
    if (j) out.push(j);
  }
  return out;
}

function parseBreezy(company, data, source) {
  const list = Array.isArray(data) ? data : (data && (data.jobs || data.positions)) || [];
  const out = [];
  for (const r of list) {
    const title = r.name || r.title;
    if (!title) continue;
    const loc = locText((r.location && (r.location.name || r.location.city || r.location.country)) || r.location);
    const isRemote = !!(r.location && r.location.is_remote) || /remote/i.test(String(loc));
    if (!isUsJob(loc, (r.location && r.location.country) || "", isRemote)) continue;
    const j = normalizeJob({
      company, title, location: loc || "United States",
      applyUrl: r.url || r.published_url || "",
      deptRaw: (r.department && r.department.name) || r.department || r.category || "",
      publishedAt: r.published_date || r.created_at,
      isRemote, source, sourceKind: "ats", desc: r.description || "",
    });
    if (j) out.push(j);
  }
  return out;
}

function parsePinpoint(company, data, source) {
  const list = Array.isArray(data) ? data : (data && (data.data || data.postings || data.jobs)) || [];
  const out = [];
  for (const r of list) {
    const title = r.title || r.name;
    if (!title) continue;
    const loc = locText(r.location_name || r.location || (r.workplace_type) || "");
    const isRemote = /remote/i.test(String(r.workplace_type || loc));
    if (!isUsJob(loc, r.country || "", isRemote)) continue;
    const j = normalizeJob({
      company, title, location: loc || "United States",
      applyUrl: r.url || r.job_url || "",
      deptRaw: (r.department && r.department.name) || r.department || "",
      publishedAt: r.created_at || r.published_at,
      isRemote, workplaceType: r.workplace_type,
      source, sourceKind: "ats", desc: r.description || "",
    });
    if (j) out.push(j);
  }
  return out;
}

function parseRippling(company, data, source) {
  const list = (data && (data.items || data.jobs || data.data)) || (Array.isArray(data) ? data : []);
  const out = [];
  for (const r of list) {
    const title = r.title || r.name;
    if (!title) continue;
    const loc = locText(r.location || r.locations || (r.department && r.department.location) || "");
    const isRemote = /remote/i.test(String(loc));
    if (!isUsJob(loc, "", isRemote)) continue;
    const j = normalizeJob({
      company, title, location: loc || "United States",
      applyUrl: r.url || r.jobUrl || r.job_url || "",
      deptRaw: (r.department && (r.department.name || r.department)) || "",
      isRemote, source, sourceKind: "ats", desc: r.description || "",
    });
    if (j) out.push(j);
  }
  return out;
}

function parseGem(company, data, source) {
  const list = (data && (data.job_posts || data.jobs || data.results)) || (Array.isArray(data) ? data : []);
  const out = [];
  for (const r of list) {
    const title = r.title || r.name;
    if (!title) continue;
    const loc = locText((r.offices && r.offices[0] && r.offices[0].name) || r.location || "");
    const isRemote = /remote/i.test(String(loc));
    if (!isUsJob(loc, "", isRemote)) continue;
    const j = normalizeJob({
      company, title, location: loc || "United States",
      applyUrl: r.url || r.job_url || r.apply_url || "",
      deptRaw: (r.departments && r.departments[0] && r.departments[0].name) || r.department || "",
      publishedAt: r.first_published || r.published_at || r.updated_at,
      isRemote, source, sourceKind: "ats", desc: r.content_plain || r.content_html || "",
    });
    if (j) out.push(j);
  }
  return out;
}


export function parseAts(type, company, data) {
  const source = `${company} (${sourceLabel(type)})`;
  if (type === "greenhouse") return parseGreenhouse(company, data || {}, source);
  if (type === "ashby") return parseAshby(company, data || {}, source);
  if (type === "lever") return parseLever(company, data, source);
  if (type === "workable") return parseWorkable(company, data || {}, source);
  if (type === "smartrecruiters") return parseSmartRecruiters(company, data || {}, source);
  if (type === "recruitee") return parseRecruitee(company, data || {}, source);
  if (type === "bamboohr") return parseBamboo(company, data || {}, source);
  if (type === "teamtailor") return parseTeamtailor(company, data || {}, source);
  if (type === "breezy") return parseBreezy(company, data || {}, source);
  if (type === "pinpoint") return parsePinpoint(company, data || {}, source);
  if (type === "rippling") return parseRippling(company, data || {}, source);
  if (type === "gem") return parseGem(company, data || {}, source);
  return [];
}

export function countAtsRaw(type, data) {
  if (!data) return 0;
  if (type === "lever" || type === "breezy") return Array.isArray(data) ? data.length : (data.jobs || data.positions || []).length;
  if (type === "workable") return (data.jobs || []).length;
  if (type === "smartrecruiters") return (data.content || data.jobs || []).length;
  if (type === "recruitee") return (data.offers || (Array.isArray(data) ? data : [])).length;
  if (type === "bamboohr") return (data.result || data.jobs || (Array.isArray(data) ? data : [])).length;
  if (type === "teamtailor") return (data.items || data.jobs || []).length;
  if (type === "pinpoint") return (Array.isArray(data) ? data : (data.data || data.postings || data.jobs || [])).length;
  if (type === "rippling") return (data.items || data.jobs || data.data || (Array.isArray(data) ? data : [])).length;
  if (type === "gem") return (data.job_posts || data.jobs || data.results || (Array.isArray(data) ? data : [])).length;
  return (data.jobs || []).length;
}

/** Walk JSON text and copy only small allowlisted fields, skipping huge description strings. */
export function extractSlimJobs(text, offset, maxBytes) {
  const startLimit = Math.min(text.length, offset + maxBytes);
  let i = offset;
  if (offset === 0) {
    const m = text.indexOf('"jobs"');
    const arr = m >= 0 ? text.indexOf("[", m) : text.indexOf("[");
    if (arr < 0) return { jobs: [], nextOffset: text.length, done: true };
    i = arr + 1;
  }
  const jobs = [];
  let done = false;
  while (i < text.length) {
    while (i < text.length && (text[i] === " " || text[i] === "\n" || text[i] === "\r" || text[i] === "\t" || text[i] === ",")) i++;
    if (i >= text.length) { done = true; break; }
    if (text[i] === "]") { i++; done = true; break; }
    if (text[i] !== "{") { i++; continue; }
    if (i >= startLimit && jobs.length) break;
    const parsed = readJsonObjectSlim(text, i);
    if (!parsed) { done = true; break; }
    i = parsed.end;
    if (parsed.value) jobs.push(parsed.value);
  }
  return { jobs, nextOffset: i, done };
}

const KEEP_KEYS = new Set(["title","location","locationName","department","departmentName","team","employmentType","workplaceType","isRemote","isListed","jobUrl","applyUrl","absolute_url","publishedAt","first_published","updated_at","id","name","text","hostedUrl","categories","address","departments","telecommuting","city","country","shortcode","url","createdAt","created_at","published_on","releasedDate","remote","content","ref","function","descriptionPlain","descriptionHtml","description","descriptionBody","compensation","compensationTierSummary","scrapeableCompensationSalarySummary","salary","salary_min","salary_max","salaryMin","salaryMax","salaryPeriod","salaryCurrency","salaryRange","pay_input_ranges","lists"]);

function readJsonObjectSlim(s, i) {
  if (s[i] !== "{") return null;
  i++;
  const obj = {};
  while (i < s.length) {
    while (i < s.length && " \n\r\t,".includes(s[i])) i++;
    if (i >= s.length) return null;
    if (s[i] === "}") return { value: obj, end: i + 1 };
    if (s[i] !== '"') return null;
    const k = readJsonString(s, i);
    if (!k) return null;
    i = k.end;
    while (i < s.length && " \n\r\t:".includes(s[i])) i++;
    if (KEEP_KEYS.has(k.value) || k.value === "postalAddress" || k.value === "addressCountry") {
      const v = readJsonValue(s, i, true);
      if (!v) return null;
      obj[k.value] = v.value;
      i = v.end;
    } else {
      const v = skipJsonValue(s, i);
      if (v < 0) return null;
      i = v;
    }
  }
  return null;
}

function readJsonString(s, i) {
  if (s[i] !== '"') return null;
  let o = "";
  i++;
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") {
      const n = s[i + 1];
      if (n === "u" && i + 5 < s.length) {
        o += String.fromCharCode(parseInt(s.slice(i + 2, i + 6), 16) || 32);
        i += 6;
        continue;
      }
      const map = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", '"': '"', "\\": "\\", "/": "/" };
      o += map[n] !== undefined ? map[n] : n;
      i += 2;
      continue;
    }
    if (c === '"') return { value: o, end: i + 1 };
    o += c;
    i++;
  }
  return null;
}

function skipJsonString(s, i) {
  if (s[i] !== '"') return -1;
  i++;
  while (i < s.length) {
    const c = s.charCodeAt(i);
    if (c === 92) { i += 2; continue; }
    if (c === 34) return i + 1;
    i++;
  }
  return -1;
}

function skipJsonValue(s, i) {
  while (i < s.length && " \n\r\t".includes(s[i])) i++;
  if (s[i] === '"') return skipJsonString(s, i);
  if (s[i] === "{") {
    let d = 1; i++;
    while (i < s.length && d) {
      if (s[i] === '"') { i = skipJsonString(s, i); if (i < 0) return -1; continue; }
      if (s[i] === "{") d++;
      else if (s[i] === "}") d--;
      i++;
    }
    return i;
  }
  if (s[i] === "[") {
    let d = 1; i++;
    while (i < s.length && d) {
      if (s[i] === '"') { i = skipJsonString(s, i); if (i < 0) return -1; continue; }
      if (s[i] === "[") d++;
      else if (s[i] === "]") d--;
      i++;
    }
    return i;
  }
  while (i < s.length && !",}]".includes(s[i])) i++;
  return i;
}

function readJsonValue(s, i, keep) {
  while (i < s.length && " \n\r\t".includes(s[i])) i++;
  if (s[i] === '"') {
    const r = readJsonString(s, i);
    return r ? { value: r.value, end: r.end } : null;
  }
  if (s[i] === "{") {
    if (!keep) return { value: {}, end: skipJsonValue(s, i) };
    return readJsonObjectSlim(s, i);
  }
  if (s[i] === "[") {
    const arr = [];
    i++;
    while (i < s.length) {
      while (i < s.length && " \n\r\t,".includes(s[i])) i++;
      if (s[i] === "]") return { value: arr, end: i + 1 };
      const v = readJsonValue(s, i, keep);
      if (!v) return null;
      arr.push(v.value);
      i = v.end;
    }
    return null;
  }
  if (s.startsWith("true", i)) return { value: true, end: i + 4 };
  if (s.startsWith("false", i)) return { value: false, end: i + 5 };
  if (s.startsWith("null", i)) return { value: null, end: i + 4 };
  const m = s.slice(i).match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
  if (m) return { value: Number(m[0]), end: i + m[0].length };
  return null;
}

export function xmlTag(block, tag) {
  const cdata = block.match(new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>`, "i"));
  if (cdata) return cdata[1].trim();
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? stripHtml(m[1]).trim() : "";
}

export function extractRssItems(text, offset, maxBytes) {
  const endAt = Math.min(text.length, (offset || 0) + maxBytes);
  const items = [];
  let i = offset || 0;
  let done = false;
  while (i < text.length) {
    const a = text.indexOf("<item", i);
    if (a < 0) { done = true; break; }
    const b = text.indexOf("</item>", a);
    if (b < 0) { done = true; break; }
    if (a >= endAt && items.length) break;
    const block = text.slice(a, b + 7);
    items.push({
      title: xmlTag(block, "title"),
      link: xmlTag(block, "link") || xmlTag(block, "guid"),
      description: xmlTag(block, "description"),
      pubDate: xmlTag(block, "pubDate"),
      region: xmlTag(block, "region"),
      country: xmlTag(block, "country"),
      category: xmlTag(block, "category"),
      type: xmlTag(block, "type"),
      companyName: xmlTag(block, "himalayasJobs:companyName") || xmlTag(block, "dc:creator"),
      locationRestriction: xmlTag(block, "himalayasJobs:locationRestriction"),
      raw: block,
    });
    i = b + 7;
  }
  if (i >= text.length) done = true;
  return { items, nextOffset: i, done };
}

export function jobsFromRemotive(data) {
  const out = [];
  for (const r of (data && data.jobs) || []) {
    const loc = r.candidate_required_location || "";
    if (!isUsOrRemoteUs(loc, loc, true)) continue;
    const j = normalizeJob({
      company: r.company_name, title: r.title, location: loc || "Remote — U.S.",
      applyUrl: r.url, deptRaw: r.category || (r.tags || []).join(" "),
      publishedAt: r.publication_date, isRemote: true,
      source: "Remotive", sourceKind: "aggregator", sourceUrl: r.url,
      desc: r.description, type: r.job_type || "Full-time",
      salary: r.salary, salaryCurrency: "USD",
    });
    if (j) out.push(j);
  }
  return out;
}

export function jobsFromRemoteOK(data) {
  const list = Array.isArray(data) ? data : [];
  const out = [];
  for (const r of list) {
    if (!r || r.legal || !r.position && !r.title) continue;
    const title = r.position || r.title;
    const loc = r.location || (Array.isArray(r.location) ? r.location.join(", ") : "") || "";
    if (!isUsOrRemoteUs(String(loc), "", true)) continue;
    const url = r.url || r.apply_url || (r.slug ? `https://remoteOK.com/remote-jobs/${r.slug}` : "");
    const pub = r.date || (r.epoch ? new Date(Number(r.epoch) * 1000).toISOString() : null);
    const j = normalizeJob({
      company: r.company, title, location: loc || "Remote — U.S.",
      applyUrl: url, deptRaw: (r.tags || []).join(" "), publishedAt: pub,
      isRemote: true, source: "Remote OK", sourceKind: "aggregator", sourceUrl: url,
      desc: r.description, type: r.type || "Full-time",
      salary_min: r.salary_min, salary_max: r.salary_max, salaryCurrency: "USD", salaryPeriod: "yearly",
    });
    if (j) out.push(j);
  }
  return out;
}

export function jobsFromWwrItems(items) {
  const out = [];
  for (const it of items) {
    const loc = [it.region, it.country, it.locationRestriction].filter(Boolean).join(", ");
    if (!isUsOrRemoteUs(loc || it.description.slice(0, 200), it.country, true)) continue;
    let company = it.companyName, title = it.title;
    const m = String(it.title || "").match(/^(.+?):\s*(.+)$/);
    if (m) { company = company || m[1].trim(); title = m[2].trim(); }
    const j = normalizeJob({
      company, title, location: loc || "Remote — U.S.",
      applyUrl: it.link, deptRaw: it.category, publishedAt: it.pubDate,
      isRemote: true, source: "We Work Remotely", sourceKind: "aggregator",
      sourceUrl: it.link, desc: it.description, type: it.type || "Full-time",
    });
    if (j) out.push(j);
  }
  return out;
}

export function jobsFromHimalayasItems(items) {
  const out = [];
  for (const it of items) {
    const loc = it.locationRestriction || it.region || it.description.slice(0, 120);
    if (!isUsOrRemoteUs(loc, it.locationRestriction, true)) continue;
    const j = normalizeJob({
      company: it.companyName, title: it.title, location: loc || "Remote — U.S.",
      applyUrl: it.link, deptRaw: it.category, publishedAt: it.pubDate,
      isRemote: true, source: "Himalayas", sourceKind: "aggregator",
      sourceUrl: it.link, desc: it.description,
    });
    if (j) out.push(j);
  }
  return out;
}

export function jobsFromJobicy(data) {
  const list = (data && (data.jobs || data.data)) || [];
  const out = [];
  for (const r of list) {
    const loc = r.jobGeo || r.geo || "";
    if (!isUsOrRemoteUs(String(loc), "", true)) continue;
    const url = r.url || r.jobUrl;
    const j = normalizeJob({
      company: r.companyName || r.company, title: r.jobTitle || r.title,
      location: loc || "Remote — U.S.", applyUrl: url,
      deptRaw: Array.isArray(r.jobIndustry) ? r.jobIndustry.join(" ") : (r.jobIndustry || r.category || ""),
      publishedAt: r.pubDate || r.jobPublish || r.publishedAt,
      isRemote: true, source: "Jobicy", sourceKind: "aggregator", sourceUrl: url,
      desc: r.jobDescription || r.jobExcerpt || r.excerpt,
      type: Array.isArray(r.jobType) ? r.jobType[0] : (r.jobType || "Full-time"),
      salaryMin: r.salaryMin, salaryMax: r.salaryMax,
      salaryCurrency: r.salaryCurrency, salaryPeriod: r.salaryPeriod,
    });
    if (j) out.push(j);
  }
  return out;
}

const ATS_PATTERNS = [
  { type: "greenhouse", re: /(?:job-boards|boards)\.greenhouse\.io\/([a-z0-9-]+)/gi },
  { type: "greenhouse", re: /boards-api\.greenhouse\.io\/v1\/boards\/([a-z0-9-]+)/gi },
  { type: "ashby", re: /jobs\.ashbyhq\.com\/([a-zA-Z0-9_-]+)/gi },
  { type: "ashby", re: /api\.ashbyhq\.com\/posting-api\/job-board\/([a-zA-Z0-9_-]+)/gi },
  { type: "lever", re: /jobs\.lever\.co\/([a-zA-Z0-9_-]+)/gi },
  { type: "lever", re: /api\.lever\.co\/v0\/postings\/([a-zA-Z0-9_-]+)/gi },
  { type: "workable", re: /apply\.workable\.com\/([a-z0-9-]+)(?:\/|$)/gi },
  { type: "smartrecruiters", re: /jobs\.smartrecruiters\.com\/([a-zA-Z0-9_.-]+)/gi },
  { type: "recruitee", re: /([a-z0-9-]+)\.recruitee\.com/gi },
  { type: "bamboohr", re: /([a-z0-9-]+)\.bamboohr\.com/gi },
  { type: "teamtailor", re: /([a-z0-9-]+)\.teamtailor\.com/gi },
  { type: "breezy", re: /([a-z0-9-]+)\.breezy\.hr/gi },
  { type: "pinpoint", re: /([a-z0-9-]+)\.pinpointhq\.com/gi },
  { type: "rippling", re: /api\.rippling\.com\/platform\/api\/ats\/v[12]\/board\/([a-z0-9-]+)/gi },
  { type: "gem", re: /(?:jobs\.gem\.com|api\.gem\.com\/job_board\/v0)\/([a-zA-Z0-9_-]+)/gi },
];

function decodeEntities(s) {
  return String(s || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

export function extractAtsTokens(text) {
  text = decodeEntities(text);
  const found = [];
  const seen = new Set();
  for (const { type, re } of ATS_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const token = m[1];
      if (!token || /^(job|jobs|j|api|v0|v1|embed)$/i.test(token)) continue;
      const key = `${type}:${token.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ type, token: token.toLowerCase() });
    }
  }
  return found;
}

function stageFromHn(text) {
  const t = String(text || "");
  const yc = t.match(/\bYC\s*[WSF]\d{2}\b/i);
  if (yc) return yc[0].toUpperCase().replace(/\s+/g, " ");
  const ser = t.match(/\bSeries\s+[A-F]\+?\b/i);
  if (ser) return ser[0];
  if (/\b(seed|pre-seed)\b/i.test(t)) return (t.match(/\b(pre-seed|seed)\b/i) || [])[0];
  return null;
}

export function jobsFromHnComments(hits) {
  const out = [];
  const tokens = [];
  for (const h of hits || []) {
    const text = stripHtml(h.comment_text || h.story_text || "");
    if (!text) continue;
    tokens.push(...extractAtsTokens(`${h.comment_text || ""} ${h.story_url || ""}`));
    const first = text.split(/\n/)[0].trim();
    if (first.length < 8 || first.length > 220) continue;
    // Typical HN hiring line: Company | Role | Location | REMOTE
    const parts = first.split(/\s*\|\s*/);
    let company, title, loc = "";
    if (parts.length >= 2) {
      company = parts[0].replace(/\s*\(.*$/, "").trim();
      title = parts[1].replace(/\s*\(.*$/, "").trim();
      loc = parts.slice(2).join(" | ");
    } else if (/\b(hiring|looking for|role)\b/i.test(first)) {
      const m = first.match(/^([^,:|—–-]{2,60})\s*[:—–-]\s*(.+)$/);
      if (!m) continue;
      company = m[1].trim();
      title = m[2].trim();
    } else continue;
    if (!isUsOrRemoteUs(loc || text.slice(0, 300), "", /remote/i.test(first + loc))) continue;
    const url = `https://news.ycombinator.com/item?id=${h.objectID}`;
    const j = normalizeJob({
      company, title, location: loc || "Remote — U.S.",
      applyUrl: url, publishedAt: h.created_at, isRemote: /remote/i.test(first + loc),
      source: "Hacker News", sourceKind: "aggregator", sourceUrl: url,
      desc: snippet(text, 280), stage: stageFromHn(text),
    });
    if (j) out.push(j);
  }
  // unique tokens
  const seen = new Set();
  const uniq = [];
  for (const t of tokens) {
    const k = t.type + ":" + t.token;
    if (seen.has(k)) continue;
    seen.add(k);
    uniq.push(t);
  }
  return { jobs: out, tokens: uniq };
}

export function dedupeJobs(jobs) {
  const seen = new Set();
  const out = [];
  for (const j of jobs) {
    if (!j) continue;
    const k = jobKey(j.company, j.applyUrl, j.title);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(j);
  }
  return out;
}

export function sortNewest(jobs) {
  return jobs.slice().sort((a, b) => (a.days || 0) - (b.days || 0) || String(a.title).localeCompare(b.title));
}

export function capNewest(jobs, n) {
  return sortNewest(jobs).slice(0, n);
}

export function mergeArchive(prev, fresh, nowIso) {
  const map = new Map();
  for (const j of prev || []) {
    if (j && j.id) map.set(j.id, { ...j });
  }
  const seenIds = new Set();
  for (const j of fresh || []) {
    seenIds.add(j.id);
    const old = map.get(j.id);
    map.set(j.id, {
      ...j,
      status: "open",
      firstSeen: (old && old.firstSeen) || nowIso,
      lastSeen: nowIso,
      closedAt: null,
    });
  }
  for (const [id, old] of map) {
    if (seenIds.has(id)) continue;
    if (old.status === "open") {
      map.set(id, { ...old, status: "closed", closedAt: nowIso });
    }
  }
  const cutoff = Date.now() - RETAIN_DAYS * 86400000;
  let all = [...map.values()].filter((j) => {
    if (j.status === "open") return true;
    const last = Date.parse(j.lastSeen || j.closedAt || 0);
    return !last || last >= cutoff;
  });
  if (all.length > MAX_PER_COMPANY) {
    const open = all.filter((j) => j.status === "open");
    const closed = all.filter((j) => j.status !== "open")
      .sort((a, b) => Date.parse(b.lastSeen || 0) - Date.parse(a.lastSeen || 0));
    all = open.concat(closed).slice(0, MAX_PER_COMPANY);
    // if still over because many open, keep all open then fill
    if (open.length > MAX_PER_COMPANY) all = capNewest(open, MAX_PER_COMPANY);
  }
  return all;
}

export function pruneGlobal(companyArchives) {
  const all = [];
  for (const jobs of Object.values(companyArchives)) all.push(...(jobs || []));
  if (all.length <= MAX_ARCHIVE) return companyArchives;
  const open = all.filter((j) => j.status === "open");
  const closed = all.filter((j) => j.status !== "open")
    .sort((a, b) => Date.parse(b.lastSeen || 0) - Date.parse(a.lastSeen || 0));
  const keepClosed = Math.max(0, MAX_ARCHIVE - open.length);
  const keep = new Set(open.concat(closed.slice(0, keepClosed)).map((j) => j.id));
  const next = {};
  for (const [co, jobs] of Object.entries(companyArchives)) {
    next[co] = (jobs || []).filter((j) => keep.has(j.id));
  }
  return next;
}

export function careersUrl(company, jobs) {
  const open = (jobs || []).find((j) => j.status === "open" && j.sourceKind === "ats" && j.applyUrl);
  if (open && open.applyUrl) {
    try {
      const u = new URL(open.applyUrl);
      return u.origin + "/";
    } catch (e) { /* ignore */ }
  }
  const any = (jobs || [])[0];
  if (any && any.sourceUrl) return any.sourceUrl;
  return SITE + "/companies/" + companySlug(company);
}

export const DEPT_SLUGS = {
  Engineering: "engineering",
  Product: "product",
  Design: "design",
  Sales: "sales",
  Marketing: "marketing",
  Data: "data",
  Operations: "operations",
};

export function skippedSources() {
  return [
    { name: "Arbeitnow", reason: "Site terms limit use to personal transitory viewing and restrict public display; listings are also Germany-focused, which does not fit this USA-only board." },
    { name: "LinkedIn", reason: "No public reuse API for aggregating jobs; scraping is forbidden by its terms." },
    { name: "Wellfound (AngelList)", reason: "No public reuse feed used here; scraping/login would violate typical terms." },
    { name: "Indeed", reason: "Terms and robots.txt do not allow scraping or unlicensed aggregation." },
    { name: "Glassdoor", reason: "Terms and robots.txt do not allow scraping or unlicensed aggregation." },
    { name: "YC company directory HTML and api.ycombinator.com", reason: "The directory HTML is not scraped. The official companies API sends robots.txt Disallow: / for all user agents, so it is not fetched." },
    { name: "yc-oss company dump", reason: "Third-party Algolia dump with no published license, so it is not used as a dataset." },
    { name: "Crunchbase", reason: "Not scraped; no licensed public reuse feed is used here." },
    { name: "Product Hunt", reason: "The official API requires an API key and is not used in this free, no-secrets setup." },
    { name: "SEC Form D / EDGAR", reason: "Public, but filings do not reliably include careers-page or ATS URLs, so they were not used." },
    { name: "Himalayas JSON API (full database)", reason: "The full API is very large. Only the official public RSS (latest 100 jobs), with required attribution, is used." },
  ];
}
