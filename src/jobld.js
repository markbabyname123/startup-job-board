// Google JobPosting structured data for individual job pages.
// Follows https://developers.google.com/search/docs/appearance/structured-data/job-posting
// Required: title, description (full HTML), datePosted, hiringOrganization, jobLocation
// (or jobLocationType TELECOMMUTE + applicantLocationRequirements). Recommended:
// validThrough, employmentType, baseSalary (only when the employer states it),
// directApply, identifier.
import { SITE, isSubstantialDesc, allowsJobPostingSchema, sanitizeJobHtml } from "./board.js";
import { STATES, jobStates } from "./hubs.js";

const NON_US = /\b(united kingdom|\buk\b|england|london|ireland|dublin|canada|toronto|vancouver|montreal|ontario|india|bangalore|bengaluru|hyderabad|germany|berlin|munich|france|paris|spain|madrid|barcelona|netherlands|amsterdam|poland|warsaw|portugal|lisbon|israel|tel aviv|singapore|australia|sydney|melbourne|japan|tokyo|brazil|são paulo|sao paulo|mexico city|argentina|buenos aires|colombia|philippines|emea|apac|latam|europe)\b/i;
let _sn = null;
const stateNames = () => (_sn || (_sn = new Map(STATES.map((s) => [s.code, s.name]))));
const VALID_FOR_DAYS = 30;

/** Display-name fixes for registry names that came through with stray punctuation. */
const NAME_FIX = { "senior-software-engineer": "DuckDuckGo" };
export function cleanCompany(name, slug) {
  if (slug && NAME_FIX[slug]) return NAME_FIX[slug];
  let n = String(name || "").replace(/^[\s'"*•·\-–—]+/, "").replace(/[\s\[\]()*]+$/, "").replace(/\s{2,}/g, " ").trim();
  return n || String(name || "");
}

function employmentType(t) {
  const s = String(t || "").toLowerCase();
  if (/intern/.test(s)) return "INTERN";
  if (/part/.test(s)) return "PART_TIME";
  if (/contract|freelance|consult/.test(s)) return "CONTRACTOR";
  if (/temp|seasonal/.test(s)) return "TEMPORARY";
  if (/full|perm|regular|^$/.test(s)) return "FULL_TIME";
  return "OTHER";
}

/** Split an ATS location string into US PostalAddress objects (max 5). */
export function usAddresses(loc) {
  const parts = String(loc || "").split(/\s*(?:;|\||\/|\bor\b|•)\s*/i).map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (/^(remote|anywhere|united states|usa|us|u\.s\.?|hybrid|multiple locations?)\b/i.test(p) && !/,/.test(p)) continue;
    const st = jobStates({ location: p });
    if (!st.length) continue;
    const locality = p.split(",")[0].replace(/\b(remote|hybrid|hq|office)\b/gi, "").replace(/[()\-–]+/g, " ").trim();
    const addr = { "@type": "PostalAddress", addressRegion: st[0], addressCountry: "US" };
    const bareState = !/,/.test(p) && (stateNames().has(locality.toUpperCase()) || [...stateNames().values()].some((n) => n.toLowerCase() === locality.toLowerCase()));
    if (locality && !bareState && locality.length <= 60) addr.addressLocality = locality;
    out.push(addr);
    if (out.length >= 5) break;
  }
  return out;
}

/** The ISO date the job was posted (employer date, else first seen). */
export function postedIso(job) {
  const d = job.publishedAt || job.firstSeen || job.lastSeen || "";
  const t = Date.parse(d);
  return Number.isFinite(t) ? new Date(t).toISOString() : "";
}

/**
 * Returns { ld, reason }. ld is null when Google's requirements cannot be met
 * honestly (closed job, aggregator terms, no full description, non-US).
 */
export function jobPostingLd(job, { nowMs = Date.now(), descHtml = "", company = "" } = {}) {
  if (job.status === "closed") return { ld: null, reason: "closed" };
  if (!allowsJobPostingSchema(job.sourceKind)) return { ld: null, reason: "aggregator-terms" };
  if (!descHtml || !isSubstantialDesc(descHtml)) return { ld: null, reason: "no-full-description" };
  const datePosted = postedIso(job);
  if (!datePosted) return { ld: null, reason: "no-date" };
  const loc = String(job.location || "");
  const remote = job.workplace === "Remote" || /\bremote\b/i.test(loc);
  const addrs = usAddresses(loc);
  if (NON_US.test(loc) && !addrs.length && !(remote && /\b(us|usa|united states|u\.s\.)\b/i.test(loc))) return { ld: null, reason: "non-us" };
  if (!remote && !addrs.length) {
    // "United States" / "Dallas, United States": country-level (plus city when named) is still a valid PostalAddress.
    if (!/\b(united states|usa|u\.s\.a?\.?)\b/i.test(loc) || NON_US.test(loc)) return { ld: null, reason: "no-us-address" };
    const city = loc.split(/[;|]/)[0].split(",")[0].trim();
    const a = { "@type": "PostalAddress", addressCountry: "US" };
    if (city && !/\b(united states|usa|u\.s\.a?\.?|remote|hybrid)\b/i.test(city) && city.length <= 60) a.addressLocality = city;
    addrs.push(a);
  }
  const seen = Date.parse(job.lastSeen || "") || nowMs;
  let validThrough = new Date(Math.max(seen, nowMs) + VALID_FOR_DAYS * 86400000).toISOString();
  // Manual listings can carry a fixed expiry (for example 60 days after posting).
  if (job.manual && job.validThrough && Number.isFinite(Date.parse(job.validThrough))) validThrough = new Date(Date.parse(job.validThrough)).toISOString();
  if (job.postalCode) {
    for (const a of addrs) if (!a.postalCode) a.postalCode = String(job.postalCode);
  }
  const orgName = (job.manual && job.hiringOrgName) || company || job.company;
  const ld = {
    "@context": "https://schema.org/",
    "@type": "JobPosting",
    title: job.title,
    description: descHtml,
    datePosted,
    validThrough,
    employmentType: employmentType(job.type),
    hiringOrganization: { "@type": "Organization", name: orgName },
    directApply: false,
    url: `${SITE}/jobs/${job.companySlug}/${job.slug}`,
    identifier: { "@type": "PropertyValue", name: company || job.company, value: String(job.id || job.slug) },
  };
  if (addrs.length) ld.jobLocation = addrs.map((a) => ({ "@type": "Place", address: a }));
  if (remote) {
    ld.jobLocationType = "TELECOMMUTE";
    ld.applicantLocationRequirements = { "@type": "Country", name: "USA" };
  }
  const sal = plausibleSalary(job);
  if (sal) {
    ld.baseSalary = { "@type": "MonetaryAmount", currency: "USD", value: sal.min === sal.max
      ? { "@type": "QuantitativeValue", value: sal.min, unitText: "YEAR" }
      : { "@type": "QuantitativeValue", minValue: sal.min, maxValue: sal.max, unitText: "YEAR" } };
  }
  return { ld, reason: "ok" };
}

/** "senior-web-engineer-fa02876c" -> "Senior Web Engineer" (for archived URLs with no record). */
export function humanizeSlug(s) {
  return String(s || "").replace(/-[0-9a-f]{6,}$/i, "").split("-").filter(Boolean)
    .map((w) => (w.length <= 3 && /^(ai|ml|qa|ui|ux|vp|hr|it|us|sre|gtm|seo|api)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ");
}

function decodeEntities(s) {
  return String(s || "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}

/** Official description as safe HTML. Greenhouse sends entity-encoded HTML; decode then sanitize. */
export function renderableDesc(raw) {
  let s = String(raw || "");
  if (!s) return "";
  const enc = (s.match(/&lt;\/?[a-z]/gi) || []).length;
  const real = (s.match(/<\/?[a-z]/gi) || []).length;
  if (enc > real) s = sanitizeJobHtml(decodeEntities(s), 12000);
  return isSubstantialDesc(s) ? s : "";
}

/** Stated annual USD pay range, only when it looks like a real range (not a number scraped from prose). */
export function plausibleSalary(j) {
  const k = (v) => { const n = Number(v || 0); return n > 0 && n < 2000 ? n * 1000 : n; };
  const min = k(j && j.salMin), max = k(j && j.salMax);
  if (!min || !max) return null;
  const lo = Math.min(min, max), hi = Math.max(min, max);
  // Single numbers (min == max) are usually scraped from prose ("401(k)", "500,000 customers"); require a real range.
  if (lo === hi || lo < 20000 || hi > 900000 || hi / lo > 4) return null;
  return { min: lo, max: hi };
}

/** Safe stored description from any ATS field (entity-encoded or raw HTML). */
export function toSafeDesc(raw) {
  let s = String(raw || "");
  if (!s) return "";
  const enc = (s.match(/&lt;\/?[a-z]/gi) || []).length;
  const real = (s.match(/<\/?[a-z]/gi) || []).length;
  if (enc > real) s = decodeEntities(s);
  return sanitizeJobHtml(s, 12000);
}
