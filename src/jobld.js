// Google JobPosting structured data for individual job pages.
// Follows https://developers.google.com/search/docs/appearance/structured-data/job-posting
// Required: title, description (full HTML), datePosted, hiringOrganization, jobLocation
// (or jobLocationType TELECOMMUTE + applicantLocationRequirements). Recommended:
// validThrough, employmentType, baseSalary (only when the employer states it),
// directApply, identifier.
import { SITE, isSubstantialDesc, allowsJobPostingSchema } from "./board.js";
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
  if (!remote && !addrs.length) return { ld: null, reason: "no-us-address" };
  const seen = Date.parse(job.lastSeen || "") || nowMs;
  const validThrough = new Date(Math.max(seen, nowMs) + VALID_FOR_DAYS * 86400000).toISOString();
  const ld = {
    "@context": "https://schema.org/",
    "@type": "JobPosting",
    title: job.title,
    description: descHtml,
    datePosted,
    validThrough,
    employmentType: employmentType(job.type),
    hiringOrganization: { "@type": "Organization", name: company || job.company },
    directApply: false,
    url: `${SITE}/jobs/${job.companySlug}/${job.slug}`,
    identifier: { "@type": "PropertyValue", name: company || job.company, value: String(job.id || job.slug) },
  };
  if (addrs.length) ld.jobLocation = addrs.map((a) => ({ "@type": "Place", address: a }));
  if (remote) {
    ld.jobLocationType = "TELECOMMUTE";
    ld.applicantLocationRequirements = { "@type": "Country", name: "USA" };
  }
  const lo = Number(job.salMin || 0), hi = Number(job.salMax || 0);
  if (lo || hi) {
    const k = (v) => (v > 0 && v < 2000 ? v * 1000 : v);
    const min = k(lo || hi), max = k(hi || lo);
    if (min >= 15000 && max <= 2000000) {
      ld.baseSalary = { "@type": "MonetaryAmount", currency: "USD", value: min === max
        ? { "@type": "QuantitativeValue", value: min, unitText: "YEAR" }
        : { "@type": "QuantitativeValue", minValue: Math.min(min, max), maxValue: Math.max(min, max), unitText: "YEAR" } };
    }
  }
  return { ld, reason: "ok" };
}

/** "senior-web-engineer-fa02876c" -> "Senior Web Engineer" (for archived URLs with no record). */
export function humanizeSlug(s) {
  return String(s || "").replace(/-[0-9a-f]{6,}$/i, "").split("-").filter(Boolean)
    .map((w) => (w.length <= 3 && /^(ai|ml|qa|ui|ux|vp|hr|it|us|sre|gtm|seo|api)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ");
}
