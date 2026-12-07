import { companySlug } from "./board.js";

const ENTRY_RE = /\b(intern|internship|interns|apprentice|apprenticeship|co-?op|campus|university|new[\s-]?grad(?:uate)?s?|early[\s-]?career|entry[\s-]?level|junior|jr\.?|associate)\b/i;
const ENTRY_BLOCK = /\b(senior|staff|principal|director|vice president|\bvp\b|head of|chief|manager)\b/i;
const JUNIOR_OK = /\b(junior|jr\.?|associate)\b/i;

export function isEntryLevelJob(j) {
  const title = String(j.title || "");
  const level = String(j.level || "");
  if (level === "Intern / New grad" || level === "Junior") return true;
  if (!ENTRY_RE.test(title)) return false;
  // "Associate Director" / "Senior Associate" should not count as entry-level.
  if (/\b(associate director|senior associate|principal associate)\b/i.test(title)) return false;
  if (ENTRY_BLOCK.test(title) && !JUNIOR_OK.test(title) && !/\b(intern|new[\s-]?grad)/i.test(title)) return false;
  return true;
}

const AI_RE = /\b(ai|a\.i\.|artificial intelligence|machine learning|\bml\b|deep learning|llm|llms|large language|generative ai|genai|neural|nlp|computer vision|foundation model|inference|gpu cluster)\b/i;
const AI_COMPANY = /^(openai|anthropic|perplexity|xai|cohere|huggingface|hugging face|mistral|scale ai|together ai|groq|anysphere|cursor|adept|inflection|character\.ai|runway|midjourney|harvey)\b/i;

export function hasAiSignal(j) {
  const blob = `${j.title || ""} ${j.company || ""} ${j.dept || ""} ${j.desc || ""} ${j.stage || ""}`;
  if (AI_COMPANY.test(String(j.company || "").trim())) return true;
  return AI_RE.test(blob);
}

export function isEngineeringRole(j) {
  if (j.dept === "Engineering" || j.dept === "Data") return true;
  return /\b(engineer|developer|scientist|research|devops|sre|infrastructure|security|machine learning|data scientist|software)\b/i.test(j.title || "");
}

const FINTECH_RE = /\b(fintech|payments?|banking|neobank|spend management|expense|payroll|invoice|billing|underwriting|lending|loan|credit card|debit|treasury|accounts payable|accounts receivable|ach|wire transfer|kyc|bank account|wealth(?:tech)?|brokerage|trading|card issuing)\b/i;
const FINTECH_COMPANY = /^(stripe|ramp|mercury|gusto|brex|plaid|affirm|chime|robinhood|coinbase|kraken|okx|marqeta|adyen|checkout\.com|wise|unit|treasury prime)\b/i;

export function hasFintechSignal(j) {
  if (FINTECH_COMPANY.test(String(j.company || "").trim())) return true;
  return FINTECH_RE.test(`${j.title || ""} ${j.company || ""} ${j.desc || ""}`);
}

export function isSalesRole(j) {
  if (j.dept === "Sales") return true;
  return /\b(account executive|account manager|sales|business development|\bbdr\b|\bsdr\b|ae,|go-to-market|\bgtm\b)\b/i.test(j.title || "");
}

export function isPmRole(j) {
  if (j.dept === "Product" && /\b(product|pm)\b/i.test(j.title || "")) return true;
  return /\b(product manager|product management|group product|principal product|associate product manager|\bapm\b|product lead|director of product|head of product|vp of product|vp, product)\b/i.test(j.title || "");
}

export function isRemoteJob(j) {
  if (j.workplace === "Remote") return true;
  return /\bremote\b/i.test(String(j.location || ""));
}

export function isInternshipJob(j) {
  return /\b(intern(?:ship|s)?|co-?op)\b/i.test(`${j.title || ""} ${j.level || ""}`);
}

/** Minimum open roles before a city+role landing page is indexed and sitemapped. */
export const COMBO_MIN_OPEN = 8;

export function jobsInMetroDept(jobs, metro, dept) {
  return jobsInMetro(jobs, metro).filter((j) => (j.dept || "Operations") === dept);
}

export function hasStatedSalary(j) {
  // A stated annual range only (min < max). Single figures are usually scraped from prose.
  const k = (v) => { const n = Number(v || 0); return n > 0 && n < 2000 ? n * 1000 : n; };
  const lo = k(j && j.salMin), hi = k(j && j.salMax);
  return !!(lo && hi && lo < hi && lo >= 20000 && hi <= 900000 && hi / lo <= 4);
}

export function salaryFloor(j) {
  return Number(j.salMax || j.salMin || 0);
}

/** Open jobs only, unless caller asks otherwise. */
export function openJobs(jobs) {
  return (jobs || []).filter((j) => (j.status || "open") === "open");
}

/** Open roles from the full catalog, with snapshot fields merged in. Use this
 *  for location/guide/industry landings so they are not limited to the 2500-job
 *  homepage snapshot (which made city+role pages look empty and emit noindex
 *  while still appearing in the sitemap). */
export function openLandingJobs(allForSitemap, snapJobs) {
  const descBy = new Map();
  for (const j of snapJobs || []) {
    descBy.set(String(j.companySlug || "") + "/" + String(j.slug || ""), j);
  }
  const out = [];
  const seen = new Set();
  for (const j of allForSitemap || []) {
    if ((j.status || "open") !== "open") continue;
    const k = String(j.companySlug || "") + "/" + String(j.slug || "");
    seen.add(k);
    const full = descBy.get(k);
    out.push(full ? { ...j, ...full } : j);
  }
  for (const j of snapJobs || []) {
    const k = String(j.companySlug || "") + "/" + String(j.slug || "");
    if (seen.has(k)) continue;
    if ((j.status || "open") !== "open") continue;
    out.push(j);
  }
  return out;
}

export function jobsOverSalary(jobs, minK) {
  return openJobs(jobs).filter((j) => hasStatedSalary(j) && salaryFloor(j) >= minK)
    .sort((a, b) => salaryFloor(b) - salaryFloor(a) || String(a.title).localeCompare(b.title));
}

export function groupCompanies(jobs) {
  const map = new Map();
  for (const j of jobs || []) {
    const name = j.company;
    if (!name) continue;
    const slug = j.companySlug || companySlug(name);
    const rec = map.get(slug) || { company: name, slug, open: 0, jobs: [], stage: j.stage || null, source: j.source || "" };
    rec.open++;
    rec.jobs.push(j);
    if (j.stage && !rec.stage) rec.stage = j.stage;
    map.set(slug, rec);
  }
  return [...map.values()].sort((a, b) => b.open - a.open || a.company.localeCompare(b.company));
}

export function normalizeStage(stage) {
  const s = String(stage || "").trim();
  if (!s) return "";
  const low = s.toLowerCase();
  if (/^pre[-\s]?seed$/.test(low)) return "Pre-seed";
  if (/^seed$/.test(low)) return "Seed";
  if (/series\s*a/.test(low)) return "Series A";
  if (/series\s*b/.test(low)) return "Series B";
  if (/series\s*c/.test(low)) return "Series C";
  if (/series\s*[defg]/.test(low)) return s.replace(/^series/i, "Series");
  if (/^yc\b/i.test(s)) return s.toUpperCase().replace(/^YC/, "YC ");
  return s;
}

export function isYcBacked(stage) {
  return /^yc\b/i.test(String(stage || "").trim());
}

export function isEarlyStage(stage) {
  const n = normalizeStage(stage);
  return n === "Pre-seed" || n === "Seed" || n === "Series A" || isYcBacked(stage);
}

export function isSeriesA(stage) {
  return normalizeStage(stage) === "Series A";
}

/** Major firm names we will attribute only when the source itself stated them. Today that is YC batch labels. */
export function statedBacker(stage) {
  if (isYcBacked(stage)) {
    const batch = String(stage || "").trim();
    return { firm: "Y Combinator", label: batch, sourceNote: "YC batch as stated by the hiring source (typically a Hacker News Who is hiring comment)" };
  }
  return null;
}

export const METROS = [
  { slug: "remote", name: "Remote", short: "Remote (US)", aliases: ["remote", "us only", "united states (remote)", "remote - us", "remote (us)", "remote us", "remote-us", "usa remote", "remote — u.s", "remote — us"] },
  { slug: "new-york-city", name: "New York City", short: "New York", aliases: ["new york", "nyc", "brooklyn", "manhattan", "queens", "bronx", "new york city", "nyc metro"] },
  { slug: "san-francisco", name: "San Francisco", short: "San Francisco Bay Area", aliases: ["san francisco", "san francisco bay", "bay area", "silicon valley", "palo alto", "mountain view", "sunnyvale", "cupertino", "menlo park", "redwood city", "san mateo", "south bay", "sf,", "sf ", ", sf"] },
  { slug: "los-angeles", name: "Los Angeles", short: "Los Angeles", aliases: ["los angeles", "santa monica", "venice, ca", "culver city", "pasadena", "burbank", "hollywood", "irvine", "orange county"] },
  { slug: "seattle", name: "Seattle", short: "Seattle", aliases: ["seattle", "bellevue", "redmond", "kirkland"] },
  { slug: "boston", name: "Boston", short: "Boston", aliases: ["boston", "cambridge, ma", "cambridge, massachusetts", "somerville", "boston, ma"] },
  { slug: "austin", name: "Austin", short: "Austin", aliases: ["austin"] },
  { slug: "chicago", name: "Chicago", short: "Chicago", aliases: ["chicago"] },
  { slug: "denver", name: "Denver", short: "Denver", aliases: ["denver", "boulder", "golden, co"] },
  { slug: "miami", name: "Miami", short: "Miami", aliases: ["miami", "coral gables", "fort lauderdale", "broward"] },
  { slug: "washington-dc", name: "Washington, DC", short: "Washington, DC", aliases: ["washington, dc", "washington dc", "washington, d.c", "district of columbia", "arlington, va", "arlington, virginia", "alexandria, va", "tyson", "reston", "mclean"] },
  { slug: "atlanta", name: "Atlanta", short: "Atlanta", aliases: ["atlanta"] },
  { slug: "dallas", name: "Dallas–Fort Worth", short: "Dallas", aliases: ["dallas", "fort worth", "plano, tx", "irving, tx"] },
  { slug: "houston", name: "Houston", short: "Houston", aliases: ["houston"] },
  { slug: "philadelphia", name: "Philadelphia", short: "Philadelphia", aliases: ["philadelphia", "philly"] },
  { slug: "san-diego", name: "San Diego", short: "San Diego", aliases: ["san diego"] },
  { slug: "portland", name: "Portland, OR", short: "Portland", aliases: ["portland, or", "portland, oregon"] },
  { slug: "minneapolis", name: "Minneapolis–St. Paul", short: "Minneapolis", aliases: ["minneapolis", "st. paul", "saint paul", "twin cities"] },
  { slug: "phoenix", name: "Phoenix", short: "Phoenix", aliases: ["phoenix", "scottsdale", "tempe"] },
  { slug: "raleigh", name: "Raleigh–Durham", short: "Raleigh-Durham", aliases: ["raleigh", "durham", "chapel hill", "research triangle"] },
  { slug: "nashville", name: "Nashville", short: "Nashville", aliases: ["nashville"] },
  { slug: "salt-lake-city", name: "Salt Lake City", short: "Salt Lake City", aliases: ["salt lake", "lehi", "provo"] },
  { slug: "detroit", name: "Detroit", short: "Detroit", aliases: ["detroit", "ann arbor"] },
  { slug: "pittsburgh", name: "Pittsburgh", short: "Pittsburgh", aliases: ["pittsburgh"] },
  { slug: "columbus", name: "Columbus, OH", short: "Columbus", aliases: ["columbus, oh", "columbus, ohio"] },
  { slug: "tampa", name: "Tampa", short: "Tampa Bay", aliases: ["tampa", "st. petersburg, fl", "saint petersburg"] },
  { slug: "charlotte", name: "Charlotte", short: "Charlotte", aliases: ["charlotte"] },
  { slug: "san-jose", name: "San Jose", short: "San Jose", aliases: ["san jose"] },
];

function locBlob(j) {
  return `${j.location || ""} ${j.workplace || ""}`.toLowerCase();
}

export function metroMatches(metro, j) {
  const blob = locBlob(j);
  if (metro.slug === "remote") return isRemoteJob(j);
  if (metro.slug === "san-francisco") {
    // Do not treat standalone "SF" inside other words; aliases already include "sf," and "sf ".
    if (/\bsan francisco\b|\bbay area\b|\bsilicon valley\b/.test(blob)) return true;
  }
  if (metro.slug === "washington-dc") {
    // "Seattle, Washington" is not DC.
    if (/\bwashington,?\s*d\.?c\.?\b|\bdistrict of columbia\b/.test(blob)) return true;
    if (/\b(arlington|alexandria|mclean|reston|tyson),?\s*(va|virginia)\b/.test(blob)) return true;
    if (/\bwashington\b/.test(blob) && !/\b(seattle|tacoma|washington state)\b/.test(blob) && /\b(dc|d\.c)\b/.test(blob)) return true;
    return false;
  }
  if (metro.slug === "portland") {
    if (/\bportland,\s*me\b|\bportland,\s*maine\b/.test(blob)) return false;
  }
  for (const a of metro.aliases) {
    if (blob.includes(a)) return true;
  }
  return false;
}

export function jobsInMetro(jobs, metro) {
  return openJobs(jobs).filter((j) => metroMatches(metro, j));
}

export function countByMetro(jobs) {
  const open = openJobs(jobs);
  return METROS.map((m) => ({ ...m, count: jobsInMetro(open, m).length, companies: groupCompanies(jobsInMetro(open, m)).length }))
    .filter((m) => m.count > 0 || ["remote", "new-york-city", "san-francisco", "miami", "austin", "boston"].includes(m.slug))
    .sort((a, b) => {
      const pinned = ["remote", "new-york-city", "san-francisco", "los-angeles", "seattle", "boston", "austin", "chicago", "denver", "miami", "washington-dc", "atlanta"];
      const ia = pinned.indexOf(a.slug), ib = pinned.indexOf(b.slug);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return b.count - a.count || a.name.localeCompare(b.name);
    });
}

export function findMetro(slug) {
  return METROS.find((m) => m.slug === slug) || null;
}

export const GUIDE_PAGES = [
  { path: "/guides/startup-jobs-with-no-experience", title: "Startup jobs with no experience" },
  { path: "/guides/startup-internships", title: "Startup internships in the USA" },
  { path: "/guides/startup-equity-and-stock-options", title: "How startup equity and stock options work" },
];

export const INDUSTRY_PAGES = [
  { path: "/industries/ai-startups-hiring-engineers", title: "Best AI startups hiring engineers" },
  { path: "/industries/remote-fintech-startup-jobs", title: "Remote fintech startup jobs" },
  { path: "/industries/highest-paying-startup-sales-jobs", title: "Highest-paying startup sales jobs" },
  { path: "/industries/product-management-careers", title: "Product management careers at startups" },
];

export const FUNDING_PAGES = [
  { path: "/funding/raised-this-month", title: "Startups that raised funding this month" },
  { path: "/funding/newly-funded-hiring", title: "Newly funded companies hiring" },
  { path: "/funding/backed-by-major-vc", title: "Startups backed by major venture capital firms" },
  { path: "/funding/emerging-american-startups", title: "Emerging American startups to watch" },
];

export const BLOG_POSTS = [
  { slug: "best-startups-to-work-for-in-america", title: "Best Startups to Work for in America", date: "2026-12-01", priority: true },
  { slug: "startup-jobs-that-pay-over-150k", title: "Startup Jobs That Pay Over $150K", date: "2026-12-01", priority: true },
  { slug: "how-to-find-startup-jobs-before-everyone-else", title: "How to Find Startup Jobs Before Everyone Else", date: "2026-12-01", priority: true },
  { slug: "working-at-a-startup-vs-a-big-corporation", title: "Working at a Startup vs. a Big Corporation", date: "2026-12-01" },
  { slug: "do-startup-employees-get-equity", title: "Do Startup Employees Get Equity?", date: "2026-12-01" },
  { slug: "best-cities-for-startup-jobs-in-america", title: "Best Cities for Startup Jobs in America", date: "2026-12-01" },
  { slug: "highest-paying-startup-engineering-jobs", title: "Highest-Paying Startup Engineering Jobs", date: "2026-12-01", priority: true },
  { slug: "best-fintech-startups-to-work-for", title: "Best Fintech Startups to Work For", date: "2026-12-01" },
  { slug: "startups-that-recently-raised-series-a-funding", title: "Startups That Recently Raised Series A Funding", date: "2026-12-01", priority: true },
  { slug: "how-to-negotiate-startup-job-offers", title: "How to Negotiate Startup Job Offers", date: "2026-12-01" },
  { slug: "where-to-find-remote-ai-jobs", title: "Where to Find Remote AI Jobs", date: "2026-12-01", priority: true },
];

export function similarJobs(job, jobs, limit = 6) {
  const open = openJobs(jobs).filter((j) => j.id !== job.id && !(j.companySlug === job.companySlug && j.slug === job.slug));
  const scored = open.map((j) => {
    let s = 0;
    if (j.company === job.company) s += 3;
    if (j.dept && j.dept === job.dept) s += 2;
    if (j.workplace && j.workplace === job.workplace) s += 1;
    const words = String(job.title || "").toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    const title = String(j.title || "").toLowerCase();
    for (const w of words) if (title.includes(w)) s += 1;
    return { j, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return scored.slice(0, limit).map((x) => x.j);
}
