// Job hub helpers for startupjobsusa.com: US state hubs, the legal hub, unique
// data-driven hub copy, the free job-alert CTA, and the gradual-unlock governor
// that limits how many NEW indexable hub URLs appear per week.
import { htmlEscape, DEPT_SLUGS } from "./board.js";
import { plausibleSalary } from "./jobld.js";
import { layout, jobCard, breadcrumbLd, crumbsHtml } from "./pages.js";
import { asOf, companyCard } from "./content.js";
import {
  METROS, openJobs, groupCompanies, jobsInMetro, jobsInMetroDept, metroMatches,
  isRemoteJob, isEntryLevelJob, isInternshipJob, hasStatedSalary, COMBO_MIN_OPEN,
} from "./filters.js";

/** Minimum open roles before a state or legal hub can be indexed. */
export const HUB_MIN_OPEN = 8;
/** State and legal hubs also need several distinct employers (no one-company pages). */
export const HUB_MIN_COMPANIES = 3;
/** New indexable hub URLs allowed in the first rollout week, then per week after. */
export const UNLOCK_FIRST_WEEK = 40;
export const UNLOCK_PER_WEEK = 300;

export const STATES = [
  ["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],["CO","Colorado"],
  ["CT","Connecticut"],["DE","Delaware"],["FL","Florida"],["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],
  ["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],
  ["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],
  ["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],
  ["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],
  ["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],
  ["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],
  ["WI","Wisconsin"],["WY","Wyoming"],
].map(([code, name]) => ({ code, name, slug: name.toLowerCase().replace(/\s+/g, "-") }));

const METRO_STATE = {
  "new-york-city": "NY", "san-francisco": "CA", "los-angeles": "CA", seattle: "WA", boston: "MA", austin: "TX",
  chicago: "IL", denver: "CO", miami: "FL", atlanta: "GA", dallas: "TX", houston: "TX", philadelphia: "PA",
  "san-diego": "CA", portland: "OR", minneapolis: "MN", phoenix: "AZ", raleigh: "NC", nashville: "TN",
  "salt-lake-city": "UT", detroit: "MI", pittsburgh: "PA", columbus: "OH", tampa: "FL", charlotte: "NC", "san-jose": "CA",
};

/** Search-friendly metro label for titles/H1s (keeps the metro name, adds the state or common short form). */
const METRO_LABEL = {
  "new-york-city": "NYC (New York City)", "washington-dc": "Washington, DC", "san-francisco": "San Francisco Bay Area",
  dallas: "Dallas–Fort Worth, TX", raleigh: "Raleigh–Durham, NC", minneapolis: "Minneapolis–St. Paul, MN",
  portland: "Portland, OR", columbus: "Columbus, OH", remote: "Remote (USA)",
};
export function metroLabel(m) {
  if (!m) return "";
  if (METRO_LABEL[m.slug]) return METRO_LABEL[m.slug];
  const st = METRO_STATE[m.slug];
  return st ? m.name + ", " + st : m.name;
}
/** State display name; New York is "New York State" so it does not compete with the NYC metro hub. */
export function stateLabel(st) { return st && st.slug === "new-york" ? "New York State" : (st ? st.name : ""); }
export const fmtN = (n) => Number(n || 0).toLocaleString("en-US");

const CODE_RE = new RegExp(",\\s*(" + STATES.map((s) => s.code).join("|") + ")(?=$|[\\s,;)|/·\\-]|\\d)", "g");
const NAME_RE = new RegExp("\\b(" + STATES.map((s) => s.name).join("|") + ")\\b", "gi");
const BY_CODE = new Map(STATES.map((s) => [s.code, s]));
const BY_NAME = new Map(STATES.map((s) => [s.name.toLowerCase(), s]));

/** State codes a job's official location text points to (several for multi-site postings). */
export function jobStates(j) {
  if (j._st) return j._st;
  const loc = String(j.location || "");
  const out = new Set();
  for (const m of loc.matchAll(CODE_RE)) out.add(m[1]);
  for (const m of loc.matchAll(NAME_RE)) {
    const s = BY_NAME.get(m[1].toLowerCase());
    if (!s) continue;
    // "Washington, DC" / "Washington D.C." is the district, not the state.
    if (s.code === "WA" && /washington,?\s*d\.?\s?c\b/i.test(loc) && !/seattle|bellevue|redmond|tacoma|spokane|washington state/i.test(loc)) continue;
    // "New York, NY" counts once; "Georgia" alone could be the country, so only when US context exists.
    if (s.code === "GA" && !/atlanta|,\s*ga\b|united states|usa|\bus\b/i.test(loc)) continue;
    out.add(s.code);
  }
  for (const m of METROS) {
    const code = METRO_STATE[m.slug];
    if (code && !out.has(code) && metroMatches(m, { location: loc, workplace: "" })) out.add(code);
  }
  const arr = [...out];
  try { Object.defineProperty(j, "_st", { value: arr, enumerable: false }); } catch (e) { /* frozen */ }
  return arr;
}

export function findState(slug) { return STATES.find((s) => s.slug === slug) || null; }
export function jobsInState(jobs, st) { return openJobs(jobs).filter((j) => jobStates(j).includes(st.code)); }

const LEGAL_RE = /\b(legal|counsel|attorney|lawyer|paralegal|general counsel|compliance|privacy (?:counsel|officer|program)|regulatory|contracts? (?:manager|specialist|administrator)|commercial counsel|ip counsel|patent|trust (?:&|and) safety policy)\b/i;
export function isLegalJob(j) {
  return LEGAL_RE.test(String(j.title || "")) || /^legal\b/i.test(String(j.rawDept || ""));
}

/* ---------- Unique copy ---------- */

const SECTOR_NOTES = {
  Engineering: "Startup engineering teams are small, so one engineer often owns a whole service from design to on-call. Titles here range from early-career software engineers to staff and research roles in AI, infrastructure, security, and hardware. Read the stack and on-site expectations on the official posting before you apply.",
  Product: "Product roles at startups sit close to founders and customers. Expect fewer layers than at large companies, so product managers often write specs, run user research, and track metrics themselves. We group PMs, program managers, and product operations roles here.",
  Design: "Startup designers usually cover product, brand, and research instead of one narrow lane. Portfolios carry more weight than titles here, and many listings ask for end-to-end ownership from early concepts to shipped UI.",
  Sales: "Startup sales roles include SDRs and BDRs, account executives, solutions engineers, and partnership leads. Many postings state on-target earnings, and we show pay only when the official posting states it.",
  Marketing: "Marketing at a startup usually means growth, content, lifecycle, community, and brand handled by a small team. These listings come from official company boards, so the scope and channel focus are in the employer's own words.",
  Data: "Data roles here include analysts, data engineers, analytics engineers, and data scientists. At startups, one data hire often sets up the warehouse, dashboards, and the first experiments, so check which tools the team already uses.",
  Operations: "Operations is the broadest startup category: people, finance, recruiting, customer success, support, supply chain, field operations, and business operations. If a role does not fit engineering, product, design, sales, marketing, or data, it lands here.",
  Legal: "Startup legal and compliance hires are often the first or second lawyer at the company. Roles here include product, commercial, and employment counsel, privacy and regulatory compliance, contracts managers, and paralegals. Bar admission and licensing details are in the employer's posting.",
};

const STATE_NOTES = {
  CA: "California has the deepest startup job market in the country, centered on the San Francisco Bay Area, Los Angeles, and San Diego. Many California postings must state a pay range under state law, so pay data is more common here than elsewhere.",
  NY: "New York startup hiring is concentrated in New York City, with strong fintech, AI, media, and enterprise software employers. New York City requires pay ranges in job ads, so many listings here show a stated range.",
  TX: "Texas startup jobs cluster in Austin, Dallas–Fort Worth, and Houston. Austin leans toward software and hardware, while Dallas and Houston add fintech, energy, and logistics startups.",
  WA: "Washington startup hiring centers on Seattle and the Eastside (Bellevue, Redmond, Kirkland), with many cloud, AI, and developer-tools teams. Washington requires pay ranges in postings, so stated pay is common.",
  MA: "Massachusetts startups cluster in Boston and Cambridge, with strong biotech, robotics, and enterprise software employers that draw on local universities.",
  IL: "Illinois startup jobs are concentrated in Chicago, where fintech, logistics, healthcare, and B2B software companies hire across sales, operations, and engineering. Illinois now requires pay ranges in many postings.",
  CO: "Colorado startup hiring centers on Denver and Boulder. Colorado was early to require pay ranges in job postings, so most listings here include stated pay.",
  FL: "Florida startup jobs are growing fastest around Miami, Tampa, and Orlando, with fintech, crypto, healthcare, and remote-first companies setting up local hubs.",
  GA: "Georgia startup jobs are mostly in metro Atlanta, a center for fintech and payments, logistics, and B2B software companies.",
  NC: "North Carolina startup hiring clusters in the Raleigh–Durham Research Triangle and Charlotte, with software, life sciences, and fintech employers.",
  PA: "Pennsylvania startup jobs are split between Philadelphia (health tech, fintech) and Pittsburgh (robotics, AI, and autonomy, near Carnegie Mellon).",
  NJ: "New Jersey startup roles often sit in the New York City orbit, with fintech, health, and logistics employers across northern and central New Jersey. New Jersey requires pay ranges in job ads.",
  VA: "Virginia startup jobs cluster in Northern Virginia near Washington, DC, with many security, govtech, cloud, and defense-tech employers.",
  MD: "Maryland startup hiring centers on the Baltimore and DC suburbs, with cybersecurity, govtech, and life-science employers. Maryland requires pay ranges in postings.",
  MI: "Michigan startup jobs are concentrated around Detroit and Ann Arbor, with mobility, manufacturing tech, and software employers.",
  MN: "Minnesota startup hiring centers on Minneapolis–St. Paul, with health tech, retail tech, and B2B software teams. Minnesota requires pay ranges in many postings.",
  AZ: "Arizona startup jobs cluster in Phoenix, Scottsdale, and Tempe, with fintech, semiconductors, and customer operations roles.",
  UT: "Utah startup hiring is centered on Salt Lake City and the Lehi–Provo \"Silicon Slopes\" corridor, with SaaS, fintech, and sales-heavy teams.",
  OR: "Oregon startup jobs are mostly in Portland, with outdoor, consumer, climate, and software employers.",
  TN: "Tennessee startup hiring centers on Nashville, a hub for health-care technology and services companies.",
  OH: "Ohio startup jobs cluster in Columbus, Cleveland, and Cincinnati, with insurance tech, health, logistics, and B2B software employers.",
  CT: "Connecticut startup jobs include fintech, insurance tech, and health companies, many within reach of New York City.",
  NV: "Nevada startup roles include Las Vegas and Reno employers in gaming tech, logistics, and energy storage.",
  WI: "Wisconsin startup jobs center on Madison and Milwaukee, with health tech and manufacturing software employers.",
  MO: "Missouri startup hiring clusters in St. Louis and Kansas City, with fintech, agtech, and health employers.",
  IN: "Indiana startup jobs center on Indianapolis, with B2B SaaS, marketing tech, and health employers.",
  NH: "New Hampshire startup roles are often in the greater Boston orbit, with software and hardware employers.",
  RI: "Rhode Island startup jobs are concentrated around Providence, with health, design, and maritime tech employers.",
  DE: "Delaware startup roles are mostly in Wilmington, with fintech, banking tech, and chemicals employers.",
  KS: "Kansas startup jobs cluster in the Kansas City metro, with fintech, health, and animal-health employers.",
  KY: "Kentucky startup roles center on Louisville and Lexington, with health and logistics employers.",
  LA: "Louisiana startup jobs are mostly in New Orleans and Baton Rouge, with energy, health, and software employers.",
  SC: "South Carolina startup hiring includes Charleston and Greenville, with software, health, and manufacturing employers.",
  AL: "Alabama startup jobs include Birmingham and Huntsville, with health tech, aerospace, and defense employers.",
  NM: "New Mexico startup roles include Albuquerque employers in energy, aerospace, and research spinouts.",
  ID: "Idaho startup jobs are mostly in Boise, with software, semiconductors, and outdoor-industry employers.",
  NE: "Nebraska startup hiring centers on Omaha and Lincoln, with fintech, insurance, and agtech employers.",
  OK: "Oklahoma startup jobs center on Oklahoma City and Tulsa, with energy, aerospace, and remote-work programs.",
  IA: "Iowa startup jobs include Des Moines and Iowa City, with insurance tech, agtech, and financial services employers.",
  HI: "Hawaii startup roles are few but include Honolulu employers in energy, tourism tech, and ocean science.",
};

const METRO_NOTES = {
  remote: "Remote-US roles let you work from anywhere in the United States, but many still require a time zone, a state where the company can pay payroll taxes, or occasional travel. We only include remote roles open to US-based candidates.",
  "new-york-city": "New York City has the second-largest startup job market in the US after the Bay Area, led by fintech, AI, media, health tech, and enterprise software. NYC law requires a good-faith pay range in job ads.",
  "san-francisco": "The San Francisco Bay Area is still the biggest US startup job market, especially for AI, developer tools, and infrastructure companies. Many roles are on-site or hybrid in San Francisco, Palo Alto, or Mountain View.",
  "los-angeles": "Los Angeles startup hiring spans Santa Monica, Culver City, Pasadena, and Irvine, with consumer, media, defense tech, aerospace, and health companies.",
  seattle: "Seattle-area startups (including Bellevue, Redmond, and Kirkland) hire heavily for cloud, AI, and developer-tools work, and Washington law requires pay ranges in postings.",
  boston: "Boston and Cambridge startups lean toward biotech, robotics, health tech, and enterprise software, drawing on the region's universities.",
  austin: "Austin startup hiring covers software, semiconductors, EVs, and fintech, with many companies offering hybrid roles and no state income tax.",
  chicago: "Chicago startups hire across fintech, logistics, health care, and B2B software, with many sales and operations roles alongside engineering.",
  denver: "Denver and Boulder startups hire for SaaS, climate, aerospace, and health tech, and Colorado requires pay ranges in postings.",
  miami: "Miami's startup scene grew quickly with fintech, crypto, and remote-first companies opening hubs; many roles are hybrid.",
  "washington-dc": "Washington, DC area startups (including Arlington, Reston, and McLean) focus on govtech, cybersecurity, defense tech, and policy-adjacent software.",
  atlanta: "Atlanta startups are strong in fintech and payments, logistics, and B2B software, with a large pool of sales and customer roles.",
  dallas: "Dallas–Fort Worth startups hire in fintech, real estate tech, logistics, and sales-led SaaS.",
  houston: "Houston startups focus on energy and climate tech, health care, and space and aerospace.",
  philadelphia: "Philadelphia startups are strong in health tech, life sciences, fintech, and education technology.",
  "san-diego": "San Diego startups lean toward biotech, defense tech, wireless, and health companies.",
  portland: "Portland startups include outdoor and consumer brands, climate companies, and software teams.",
  minneapolis: "Minneapolis–St. Paul startups hire in health tech, retail tech, and B2B software.",
  phoenix: "Phoenix-area startups (Scottsdale, Tempe) hire for fintech, semiconductors, and customer operations.",
  raleigh: "Raleigh–Durham startups in the Research Triangle hire for software, life sciences, and hardware.",
  nashville: "Nashville is a health-care technology hub, with many operations and sales roles at health-services startups.",
  "salt-lake-city": "Salt Lake City and the Lehi–Provo corridor host SaaS and fintech startups with large sales teams.",
  detroit: "Detroit and Ann Arbor startups focus on mobility, autonomy, manufacturing tech, and software.",
  pittsburgh: "Pittsburgh startups are known for robotics, autonomy, and AI, many with ties to Carnegie Mellon.",
  columbus: "Columbus startups hire in insurance tech, logistics, and B2B software.",
  tampa: "Tampa Bay startups hire in cybersecurity, fintech, and health tech.",
  charlotte: "Charlotte startups lean toward fintech and banking technology, near the city's large banks.",
  "san-jose": "San Jose and the South Bay host semiconductor, hardware, and enterprise software startups.",
};

function pct(n, d) { return d ? Math.round((100 * n) / d) : 0; }
function money(n) { return "$" + Math.round(n / 1000) + "k"; }
/** Annual USD from a stored salary figure (feeds store thousands, e.g. 150 = $150k). */
export function annualUsd(v) { const n = Number(v || 0); return n > 0 && n < 2000 ? n * 1000 : n; }

/** Short, data-driven facts so each hub reads differently and stays current. */
export function hubFacts(matches, { showDepts = false, showCities = false } = {}) {
  const open = openJobs(matches);
  if (!open.length) return "";
  const cos = groupCompanies(open);
  const top = cos.slice(0, 5).map((c) => `<a href="/companies/${encodeURIComponent(c.slug)}">${htmlEscape(c.company)}</a> (${c.open})`);
  const remote = open.filter(isRemoteJob).length;
  const hybrid = open.filter((j) => j.workplace === "Hybrid").length;
  const entry = open.filter(isEntryLevelJob).length;
  const intern = open.filter(isInternshipJob).length;
  const paid = open.filter((j) => plausibleSalary(j));
  const items = [];
  items.push(`<li><strong>${open.length}</strong> open role${open.length === 1 ? "" : "s"} at <strong>${cos.length}</strong> compan${cos.length === 1 ? "y" : "ies"}. Most openings: ${top.join(", ")}.</li>`);
  items.push(`<li>Work setup: ${pct(remote, open.length)}% remote${hybrid ? `, ${pct(hybrid, open.length)}% hybrid` : ""}, the rest on-site or not stated.</li>`);
  if (entry || intern) items.push(`<li>Early-career: ${entry} entry-level or junior role${entry === 1 ? "" : "s"}${intern ? ` (${intern} internship${intern === 1 ? "" : "s"})` : ""}.</li>`);
  if (paid.length >= 3) {
    const mids = paid.map((j) => (annualUsd(j.salMin || j.salMax) + annualUsd(j.salMax || j.salMin)) / 2).sort((a, b) => a - b);
    const q = (p) => mids[Math.min(mids.length - 1, Math.floor(p * mids.length))];
    items.push(`<li>Salary range: ${paid.length} posting${paid.length === 1 ? "" : "s"} state pay. Typical range ${money(q(0.25))}–${money(q(0.75))} a year (middle half of stated midpoints), median about ${money(q(0.5))}, top quarter from ${money(q(0.75))}. Figures are as stated by employers.</li>`);
  }
  if (showDepts) {
    const by = {};
    for (const j of open) by[j.dept || "Operations"] = (by[j.dept || "Operations"] || 0) + 1;
    const d = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${htmlEscape(k)} ${v}`);
    items.push(`<li>By role: ${d.join(" · ")}.</li>`);
  }
  if (showCities) {
    const by = {};
    for (const j of open) {
      const c = String(j.location || "").split(/[;|/]/)[0].split(",")[0].trim();
      if (c && c.length < 40 && !/remote|united states|usa/i.test(c)) by[c] = (by[c] || 0) + 1;
    }
    const d = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${htmlEscape(k)} ${v}`);
    if (d.length) items.push(`<li>Top cities in the postings: ${d.join(" · ")}.</li>`);
  }
  return `<h2>At a glance</h2><ul class="facts">${items.join("")}</ul>`;
}

export function sectorNote(dept) { return SECTOR_NOTES[dept] ? `<p>${htmlEscape(SECTOR_NOTES[dept])}</p>` : ""; }
export function metroNote(slug) { return METRO_NOTES[slug] ? `<p>${htmlEscape(METRO_NOTES[slug])}</p>` : ""; }

/** Free job-alert sign-up CTA (links to the existing /alerts form, prefilled). */
export function alertCta({ label, dept, loc, remote, kw } = {}) {
  const attrs = ['href="/alerts"', 'data-alert-src="hub"'];
  if (dept) attrs.push(`data-alert-dept="${htmlEscape(dept)}"`);
  if (loc) attrs.push(`data-alert-loc="${htmlEscape(loc)}"`);
  if (remote) attrs.push('data-alert-remote="1"');
  if (kw) attrs.push(`data-alert-kw="${htmlEscape(kw)}"`);
  return `<div class="cta">
    <strong>Get new ${htmlEscape(label || "startup")} jobs by email — free.</strong>
    <span class="meta">One daily digest on days with new matches. Confirm by email; unsubscribe any time.</span>
    <a class="cta-btn" ${attrs.join(" ")}>Create a free job alert</a>
  </div>`;
}

/* ---------- New hub pages ---------- */

export function stateCounts(jobs) {
  const open = openJobs(jobs);
  const by = new Map();
  for (const j of open) for (const c of jobStates(j)) by.set(c, (by.get(c) || 0) + 1);
  return STATES.map((s) => ({ ...s, count: by.get(s.code) || 0 })).filter((s) => s.count > 0).sort((a, b) => b.count - a.count);
}

export function renderStatePage(slug, jobs, generatedAtEt) {
  const st = findState(slug);
  if (!st) return null;
  const matches = jobsInState(jobs, st);
  const companies = groupCompanies(matches);
  const metros = METROS.filter((m) => METRO_STATE[m.slug] === st.code)
    .map((m) => ({ m, n: jobsInMetro(matches, m).length })).filter((x) => x.n > 0);
  const trail = [{ name: "Home", path: "/" }, { name: "Locations", path: "/locations" }, { name: st.name, path: `/locations/${st.slug}` }];
  const thin = matches.length < HUB_MIN_OPEN || companies.length < HUB_MIN_COMPANIES;
  const metroBlock = metros.length
    ? `<h2>Metro areas in ${htmlEscape(st.name)}</h2><div class="grid">${metros.map(({ m, n }) => `<a class="card" href="/locations/${m.slug}"><h3>Startup jobs in ${htmlEscape(m.name)}</h3><div class="meta">${n} open in ${htmlEscape(st.code)}</div></a>`).join("")}</div>`
    : "";
  const roleLinks = Object.entries(DEPT_SLUGS).map(([dept, s]) => {
    const n = matches.filter((j) => (j.dept || "Operations") === dept).length;
    return n ? `<a href="/roles/${s}">${htmlEscape(dept)}</a> (${n})` : "";
  }).filter(Boolean).join(" · ");
  const body = `${crumbsHtml(trail)}
    <h1>Startup jobs in ${htmlEscape(stateLabel(st))}</h1>${st.slug === "new-york" ? '<p class="meta">Looking for New York City only? See <a href="/locations/new-york-city">startup jobs in NYC</a>.</p>' : ""}
    <p class="lede">${matches.length} open official startup role${matches.length === 1 ? "" : "s"} whose posted location is in ${htmlEscape(st.name)}. ${asOf(generatedAtEt)}</p>
    ${alertCta({ label: st.name, loc: st.name })}
    ${STATE_NOTES[st.code] ? `<p>${htmlEscape(STATE_NOTES[st.code])}</p>` : ""}
    ${hubFacts(matches, { showDepts: true, showCities: true })}
    ${roleLinks ? `<p class="meta">By role in ${htmlEscape(st.name)}: ${roleLinks}</p>` : ""}
    ${metroBlock}
    <h2>Companies hiring in ${htmlEscape(st.name)}</h2>
    <div class="grid">${companies.slice(0, 48).map(companyCard).join("") || "<p>No companies matched in this snapshot.</p>"}</div>
    <h2>Open roles</h2>
    ${matches.length ? matches.slice(0, 100).map(jobCard).join("") + (matches.length > 100 ? `<p class="meta">Showing 100 of ${matches.length}.</p>` : "") : `<div class="notice">No open roles currently list ${htmlEscape(st.name)}. Browse <a href="/locations">all locations</a> or <a href="/locations/remote">remote US jobs</a>.</div>`}
    <p class="meta">How we match: a role counts for ${htmlEscape(st.name)} when its official location names a city in the state, the state, or its postal code. Multi-site postings can count for several states. Remote-only roles are on the <a href="/locations/remote">remote page</a>. Apply links go to the employer's official posting.</p>`;
  return layout({
    title: `Startup Jobs in ${stateLabel(st)}: ${fmtN(matches.length)} Open Roles (Hiring Now) | Startup Jobs USA`,
    description: `${fmtN(matches.length)} open startup jobs in ${stateLabel(st)} at ${companies.length} startups, by city and role. Direct links to official company postings, updated daily. Free email alerts.`,
    path: `/locations/${st.slug}`,
    robots: thin ? "noindex,follow" : "index,follow",
    jsonLd: breadcrumbLd(trail),
    body,
  });
}

export function legalJobs(jobs) { return openJobs(jobs).filter(isLegalJob); }

export function renderLegalPage(jobs, generatedAtEt) {
  const matches = legalJobs(jobs);
  const companies = groupCompanies(matches);
  const trail = [{ name: "Home", path: "/" }, { name: "Roles", path: "/roles" }, { name: "Legal jobs", path: "/roles/legal" }];
  const metroLinks = METROS.map((m) => ({ m, n: matches.filter((j) => metroMatches(m, j)).length })).filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n).slice(0, 12).map(({ m, n }) => `<a href="/locations/${m.slug}">${htmlEscape(m.slug === "remote" ? "Remote (US)" : m.name)}</a> (${n})`).join(" · ");
  const body = `${crumbsHtml(trail)}
    <h1>Startup legal and compliance jobs in the USA</h1>
    <p class="lede">${matches.length} open legal, counsel, privacy, compliance, and contracts role${matches.length === 1 ? "" : "s"} at US startups. ${asOf(generatedAtEt)}</p>
    ${alertCta({ label: "legal and compliance", kw: "counsel, legal, compliance, paralegal" })}
    ${sectorNote("Legal")}
    ${hubFacts(matches, { showCities: true })}
    ${metroLinks ? `<p class="meta">Where they are: ${metroLinks}</p>` : ""}
    <h2>Companies hiring legal talent</h2>
    <div class="grid">${companies.slice(0, 48).map(companyCard).join("") || "<p>None in this snapshot.</p>"}</div>
    <h2>Open legal and compliance roles</h2>
    ${matches.length ? matches.slice(0, 150).map(jobCard).join("") : `<div class="notice">No legal or compliance titles are open in this snapshot. Browse <a href="/roles/operations">operations jobs</a>.</div>`}
    <p class="meta">How we match: the official job title includes words like counsel, legal, attorney, paralegal, privacy, compliance, regulatory, or contracts. This is general job information, not legal advice.</p>`;
  return layout({
    title: `Startup Legal & Compliance Jobs: ${matches.length} Open Roles (USA) | Startup Jobs USA`,
    description: `${matches.length} open legal, counsel, privacy, and compliance jobs at US startups, from official company hiring boards. Updated daily, free alerts.`,
    path: "/roles/legal",
    robots: matches.length < HUB_MIN_OPEN || companies.length < HUB_MIN_COMPANIES ? "noindex,follow" : "index,follow",
    jsonLd: breadcrumbLd(trail),
    body,
  });
}

/* ---------- Gradual unlock governor ---------- */

function weekKey(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return t.getUTCFullYear() + "-W" + String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, "0");
}

/** Candidate hub URLs with their current open counts. Eligible = count >= min. */
export function hubCandidates(jobs) {
  const open = openJobs(jobs);
  const out = [];
  for (const m of METROS) {
    const inM = open.filter((j) => metroMatches(m, j));
    out.push({ path: `/locations/${m.slug}`, n: inM.length, min: HUB_MIN_OPEN, kind: "metro" });
    const byDept = {};
    for (const j of inM) { const d = j.dept || "Operations"; byDept[d] = (byDept[d] || 0) + 1; }
    for (const [dept, slug] of Object.entries(DEPT_SLUGS)) {
      out.push({ path: `/locations/${m.slug}/${slug}`, n: byDept[dept] || 0, min: COMBO_MIN_OPEN, kind: "combo" });
    }
  }
  const byState = new Map();
  for (const j of open) for (const c of jobStates(j)) {
    const r = byState.get(c) || { n: 0, cos: new Set() };
    r.n++; r.cos.add(j.companySlug || j.company);
    byState.set(c, r);
  }
  for (const s of STATES) {
    const r = byState.get(s.code);
    if (!r) continue;
    out.push({ path: `/locations/${s.slug}`, n: r.n, min: HUB_MIN_OPEN, kind: "state", ok: r.n >= HUB_MIN_OPEN && r.cos.size >= HUB_MIN_COMPANIES });
  }
  const lg = legalJobs(open);
  out.push({ path: "/roles/legal", n: lg.length, min: HUB_MIN_OPEN, kind: "sector", ok: lg.length >= HUB_MIN_OPEN && groupCompanies(lg).length >= HUB_MIN_COMPANIES });
  return out;
}

/**
 * state = { v, startedAt, week, weekCount, paths: { path: unlockedIso } }
 * First run grandfathers hub URLs that were already live and indexable before the
 * rollout (metros and metro+role combos that still pass the minimum). New URLs
 * (states, legal, combos that cross the minimum later) unlock biggest-first, at
 * most UNLOCK_FIRST_WEEK in the first week and UNLOCK_PER_WEEK after that.
 */
export function planUnlock(state, candidates, now = new Date()) {
  const nowIso = now.toISOString();
  const s = state && state.v === 1 ? { ...state, paths: { ...state.paths } } : null;
  const st = s || { v: 1, startedAt: nowIso, week: weekKey(now), weekCount: 0, paths: {} };
  const eligible = candidates.filter((c) => (c.ok == null ? c.n >= c.min : c.ok));
  if (!s) {
    for (const c of eligible) if (c.kind === "metro" || c.kind === "combo") st.paths[c.path] = "grandfathered";
  }
  const wk = weekKey(now);
  if (st.week !== wk) { st.week = wk; st.weekCount = 0; }
  const firstWeek = (now - new Date(st.startedAt)) < 7 * 86400000;
  const cap = firstWeek ? UNLOCK_FIRST_WEEK : UNLOCK_PER_WEEK;
  const fresh = eligible.filter((c) => !st.paths[c.path]).sort((a, b) => b.n - a.n || a.path.localeCompare(b.path));
  const newly = [];
  for (const c of fresh) {
    if (st.weekCount >= cap) break;
    st.paths[c.path] = nowIso;
    st.weekCount++;
    newly.push(c.path);
  }
  const indexable = new Set(eligible.filter((c) => st.paths[c.path]).map((c) => c.path));
  const governed = new Set(candidates.map((c) => c.path));
  return { state: st, indexable, governed, newly, pending: fresh.length - newly.length };
}

/** Force robots on a governed hub page to match the unlock decision. */
export function applyRobots(html, path, plan) {
  if (!html || !plan || !plan.governed.has(path)) return html;
  const want = plan.indexable.has(path) ? "index,follow" : "noindex,follow";
  return html.replace(/<meta name="robots" content="[^"]*" \/>/, `<meta name="robots" content="${want}" />`);
}

// ---------------------------------------------------------------------------
// Long-tail hubs: role x city x level (e.g. remote entry-level sales jobs).
// Same rules as every other hub: indexable only at HUB_MIN_OPEN+ open roles,
// and new URLs unlock gradually through planUnlock().
// ---------------------------------------------------------------------------
const SENIOR_RE = /\b(senior|sr\.?|staff|principal|lead|head of|director|vp|vice president)\b/i;
export const LEVELS = {
  "entry-level": { name: "Entry-level", lower: "entry-level", test: (j) => isEntryLevelJob(j) || isInternshipJob(j),
    note: "Entry-level here means internships, new-grad, junior, associate, and coordinator titles, or roles the employer tags as junior. Many early-stage teams train on the job, so read each posting's requirements rather than the title alone." },
  "senior": { name: "Senior", lower: "senior", test: (j) => /^(Senior|Staff|Director\+?|Principal|Lead)/i.test(String(j.level || "")) || SENIOR_RE.test(String(j.title || "")),
    note: "Senior here means senior, staff, principal, lead, head-of, and director titles. Startups often give senior hires wide scope and meaningful equity, so compare the stated pay range and the company's stage." },
};

function deptName(slug) { return Object.keys(DEPT_SLUGS).find((k) => DEPT_SLUGS[k] === slug) || ""; }

/** Long-tail hub candidates (all governed by the unlock plan). */
export function longtailCandidates(jobs, metroMembers) {
  const open = openJobs(jobs);
  const out = [];
  const lv = Object.entries(LEVELS);
  const levelOf = new Map();
  for (const j of open) levelOf.set(j, lv.filter(([, L]) => L.test(j)).map(([k]) => k));
  for (const [dept, ds] of Object.entries(DEPT_SLUGS)) {
    for (const [lk] of lv) {
      const n = open.filter((j) => (j.dept || "Operations") === dept && levelOf.get(j).includes(lk)).length;
      out.push({ path: `/roles/${ds}/${lk}`, n, min: HUB_MIN_OPEN, kind: "longtail" });
    }
  }
  for (const m of METROS) {
    const inM = metroMembers ? (metroMembers.get(m.slug) || []) : open.filter((j) => metroMatches(m, j));
    for (const [lk] of lv) {
      const lj = inM.filter((j) => (levelOf.get(j) || []).includes(lk));
      out.push({ path: `/locations/${m.slug}/${lk}`, n: lj.length, min: HUB_MIN_OPEN, kind: "longtail" });
      const by = {};
      for (const j of lj) { const d = j.dept || "Operations"; by[d] = (by[d] || 0) + 1; }
      for (const [dept, ds] of Object.entries(DEPT_SLUGS)) out.push({ path: `/locations/${m.slug}/${ds}/${lk}`, n: by[dept] || 0, min: HUB_MIN_OPEN, kind: "longtail" });
    }
  }
  return out;
}

/** Render one long-tail hub. path forms: /roles/<d>/<lvl>, /locations/<m>/<lvl>, /locations/<m>/<d>/<lvl>. */
export function renderLongtailPage(path, jobs, generatedAtEt) {
  let metro = null, ds = "", lk = "";
  let mm = path.match(/^\/roles\/([^/]+)\/([^/]+)$/);
  if (mm) { ds = mm[1]; lk = mm[2]; }
  else if ((mm = path.match(/^\/locations\/([^/]+)\/([^/]+)\/([^/]+)$/))) { metro = METROS.find((x) => x.slug === mm[1]); ds = mm[2]; lk = mm[3]; }
  else if ((mm = path.match(/^\/locations\/([^/]+)\/([^/]+)$/))) { metro = METROS.find((x) => x.slug === mm[1]); lk = mm[2]; }
  const L = LEVELS[lk];
  const dept = ds ? deptName(ds) : "";
  if (!L || (ds && !dept) || (path.startsWith("/locations/") && !metro)) return null;
  let pool = openJobs(jobs);
  if (metro) pool = pool.filter((j) => metroMatches(metro, j));
  if (dept) pool = pool.filter((j) => (j.dept || "Operations") === dept);
  const matches = pool.filter(L.test).sort((a, b) => String(b.publishedAt || b.lastSeen || "").localeCompare(String(a.publishedAt || a.lastSeen || "")));
  const companies = groupCompanies(matches);
  const isRemote = metro && metro.slug === "remote";
  const role = dept ? dept.toLowerCase() : "startup";
  const place = metro ? (isRemote ? "remote (USA)" : `in ${metro.name}`) : "in the USA";
  const h1 = isRemote
    ? `Remote ${L.lower} ${role} jobs (USA)`
    : `${L.name} ${role} jobs ${metro ? "in " + metro.name : "at US startups"}`;
  const trail = [{ name: "Home", path: "/" }];
  if (metro) {
    trail.push({ name: "Locations", path: "/locations" }, { name: isRemote ? "Remote (US)" : metro.name, path: `/locations/${metro.slug}` });
    if (dept) trail.push({ name: dept, path: `/locations/${metro.slug}/${ds}` });
  } else {
    trail.push({ name: "Roles", path: "/roles" }, { name: dept, path: `/roles/${ds}` });
  }
  trail.push({ name: L.name, path });
  const other = Object.keys(LEVELS).filter((k) => k !== lk).map((k) => {
    const p = path.replace(/\/[^/]+$/, "/" + k);
    return `<a href="${p}">${htmlEscape(LEVELS[k].name)} ${htmlEscape(role)} jobs ${htmlEscape(place)}</a>`;
  });
  const up = metro ? (dept ? `/locations/${metro.slug}/${ds}` : `/locations/${metro.slug}`) : `/roles/${ds}`;
  const siblings = dept
    ? (metro ? [`<a href="/roles/${ds}/${lk}">${htmlEscape(L.name)} ${htmlEscape(role)} jobs, all US</a>`, `<a href="/locations/${metro.slug}/${lk}">All ${htmlEscape(L.lower)} jobs ${htmlEscape(place)}</a>`] : [])
    : Object.entries(DEPT_SLUGS).map(([d, s]) => `<a href="/locations/${metro.slug}/${s}/${lk}">${htmlEscape(d)}</a>`);
  const n = matches.length;
  const body = `${crumbsHtml(trail)}
    <h1>${htmlEscape(h1)}</h1>
    <p class="lede">${n} open ${htmlEscape(L.lower)} ${htmlEscape(role)} role${n === 1 ? "" : "s"} ${htmlEscape(place)} at ${companies.length} startup${companies.length === 1 ? "" : "s"}, from official company hiring boards. ${asOf(generatedAtEt)}</p>
    ${alertCta({ label: `${L.lower} ${dept ? dept.toLowerCase() + " " : ""}`.trim(), dept: dept || "", loc: metro && !isRemote ? metro.name : "", remote: isRemote, kw: lk === "entry-level" ? "junior, entry, associate, intern, new grad" : "senior, staff, lead" })}
    <p>${htmlEscape(L.note)}</p>
    ${hubFacts(matches, { showDepts: !dept, showCities: !metro || isRemote ? false : true })}
    <p class="meta">More: <a href="${up}">all ${htmlEscape(role)} jobs ${htmlEscape(place)}</a> · ${other.join(" · ")}${siblings.length ? " · " + siblings.join(" · ") : ""}</p>
    <h2>Companies hiring</h2>
    <div class="grid">${companies.slice(0, 24).map(companyCard).join("") || "<p>None in this snapshot.</p>"}</div>
    <h2>Open ${htmlEscape(L.lower)} roles</h2>
    ${n ? matches.slice(0, 100).map(jobCard).join("") + (n > 100 ? `<p class="meta">Showing the newest 100 of ${n}.</p>` : "") : `<div class="notice">No open roles match right now. Browse <a href="${up}">all ${htmlEscape(role)} jobs ${htmlEscape(place)}</a>.</div>`}
    <p class="meta">How we match: level comes from the official job title or the employer's level tag; location from the posting. Apply links go to the employer's official posting.</p>`;
  const titleRole = dept ? dept : "Startup";
  const title = isRemote
    ? `Remote ${L.name} ${titleRole} Jobs (USA): ${n} Open Roles | Startup Jobs USA`
    : `${L.name} ${titleRole} Jobs ${metro ? "in " + metro.name : "at US Startups"}: ${n} Open Roles | Startup Jobs USA`;
  return layout({
    title,
    description: `${n} open ${L.lower} ${role} jobs ${place} at ${companies.length} startups. Official postings, stated salary ranges, updated daily. Free email alerts.`,
    path,
    robots: n < HUB_MIN_OPEN ? "noindex,follow" : "index,follow",
    jsonLd: breadcrumbLd(trail),
    body,
  });
}

/** Links from a parent hub to its long-tail children that are indexable. */
export function longtailLinks(prefix, plan, labelFn) {
  if (!plan) return "";
  const kids = [...plan.indexable].filter((p) => p.startsWith(prefix + "/") && p.slice(prefix.length + 1).split("/").length === 1 && LEVELS[p.split("/").pop()]);
  return kids.length ? `<p class="meta">By level: ${kids.map((p) => `<a href="${p}">${htmlEscape(labelFn(LEVELS[p.split("/").pop()]))}</a>`).join(" · ")}</p>` : "";
}

/** Internal-link block for the homepage: only hubs that are indexable right now, biggest first. */
export function homeHubLinks(plan) {
  if (!plan || !plan.indexable || !plan.counts) return null;
  const c = (p) => plan.counts.get(p) || 0;
  const ok = (p) => plan.indexable.has(p);
  const deptBySlug = Object.fromEntries(Object.entries(DEPT_SLUGS).map(([d, s]) => [s, d]));
  const metros = METROS.filter((m) => ok("/locations/" + m.slug))
    .map((m) => ({ p: "/locations/" + m.slug, l: m.slug === "remote" ? "Remote startup jobs (USA)" : "Startup jobs in " + metroLabel(m), n: c("/locations/" + m.slug) }))
    .sort((a, b) => b.n - a.n);
  const states = STATES.filter((s) => ok("/locations/" + s.slug))
    .map((s) => ({ p: "/locations/" + s.slug, l: "Startup jobs in " + stateLabel(s), n: c("/locations/" + s.slug) }))
    .sort((a, b) => b.n - a.n).slice(0, 30);
  const combos = [...plan.indexable].map((p) => p.match(/^\/locations\/([^/]+)\/([^/]+)$/)).filter((m) => m && deptBySlug[m[2]])
    .map((mm) => { const m = METROS.find((x) => x.slug === mm[1]); const d = deptBySlug[mm[2]]; return m ? { p: mm[0], l: m.slug === "remote" ? "Remote startup " + d.toLowerCase() + " jobs" : "Startup " + d.toLowerCase() + " jobs in " + m.name, n: c(mm[0]) } : null; })
    .filter(Boolean).sort((a, b) => b.n - a.n).slice(0, 48);
  const roles = Object.entries(DEPT_SLUGS).map(([d, s]) => ({ p: "/roles/" + s, l: "Startup " + d.toLowerCase() + " jobs" }));
  return { metros, states, combos, roles };
}
