// Funded-and-hiring page at /blog/startups-that-recently-raised-series-a-funding.
// Only companies with open jobs in the catalog are listed. Each entry leads with
// the company's open roles; funding facts are one short cited line.
// Sources: public Hacker News "Who is hiring?" posts and employer job posts that
// state a Series A, plus SEC EDGAR Form D filings (never labeled as a series).
import { htmlEscape, SITE } from "./board.js";
import { layout, breadcrumbLd } from "./pages.js";

export const FUNDED_PAGE_PATH = "/blog/startups-that-recently-raised-series-a-funding";
export const FUNDED_DATA_KEY = "funding:records";
export const FUNDED_TITLE = "Recently Funded Startups Hiring Now (Series A)";
export const FUNDED_MIN_INDEX = 10;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function fmtDate(ymd) {
  const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(ymd || "");
  return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}
function fmtMonth(ym) {
  const m = String(ym || "").match(/^(\d{4})-(\d{2})$/);
  if (!m) return String(ym || "");
  return `${MONTHS_LONG[Number(m[2]) - 1]} ${m[1]}`;
}
function usd(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return "";
  return v.toLocaleString("en-US") + " USD";
}

// Curated, source-checked records. Every funding claim below is backed by the
// linked source. Summaries are written for Startup Jobs USA.
export const FUNDED_SEED = {
  v: 1,
  curatedAt: "2026-12-07",
  seriesA: [
    {
      slug: "wirescreen", name: "WireScreen", sortDate: "2026-12-01",
      summary: "WireScreen builds an open source intelligence platform that maps corporate ownership networks to help teams assess supply chain and China-related risk.",
      claim: "Series A, according to the label in the company's own Hacker News hiring post from Dec 1, 2026. The post gives no round date.",
      sourceLabel: "Hacker News hiring post, Dec 1, 2026", sourceUrl: "https://news.ycombinator.com/item?id=50716658",
    },
    {
      slug: "rebar", name: "Rebar", sortDate: "2026-10-02",
      summary: "Rebar makes AI estimating software that reads construction drawings for commercial HVAC, plumbing, and electrical contractors and prepares a priced takeoff.",
      claim: "In its Oct 2, 2026 Hacker News hiring post, Rebar said it raised a 14 million USD Series A earlier in 2026.",
      sourceLabel: "Hacker News hiring post, Oct 2, 2026", sourceUrl: "https://news.ycombinator.com/item?id=49934530",
    },
    {
      slug: "city-detect", name: "City Detect", sortDate: "2026-10-01",
      summary: "City Detect uses AI and computer vision on street-level sensor data to map conditions such as blight for city governments.",
      claim: "Listed as Series A in City Detect's Hacker News hiring post dated Oct 1, 2026, with no round date.",
      sourceLabel: "Hacker News hiring post, Oct 1, 2026", sourceUrl: "https://news.ycombinator.com/item?id=49924016",
    },
    {
      slug: "category-labs", name: "Category Labs", sortDate: "2026-09-01",
      summary: "Category Labs, formerly Monad Labs, builds the core software for Monad, a high-performance EVM-compatible Layer 1 blockchain.",
      claim: "Its Sep 1, 2026 Hacker News hiring post says the company raised 225 million USD in Series A funding led by Paradigm, without a close date.",
      sourceLabel: "Hacker News hiring post, Sep 1, 2026", sourceUrl: "https://news.ycombinator.com/item?id=49524978",
    },
    {
      slug: "chariot-claims", name: "Chariot Claims", sortDate: "2026-09-01",
      summary: "Chariot Claims runs a platform that helps everyday people find, file, and manage legal claims, and is building software for legal case origination and claims processing.",
      claim: "Chariot Claims said it recently raised a Series A in its Sep 1, 2026 Hacker News hiring post; no amount or date is given.",
      sourceLabel: "Hacker News hiring post, Sep 1, 2026", sourceUrl: "https://news.ycombinator.com/item?id=49525348",
    },
    {
      slug: "onecrew", name: "OneCrew", sortDate: "2026-08-04",
      summary: "OneCrew sells business management software built for asphalt and concrete contractors, covering teams and workflows across the business.",
      claim: "OneCrew called itself a Series A company in its Aug 4, 2026 Hacker News hiring post; no amount or date is given.",
      sourceLabel: "Hacker News hiring post, Aug 4, 2026", sourceUrl: "https://news.ycombinator.com/item?id=49174053",
    },
    {
      slug: "vitalize", name: "Vitalize", sortDate: "2026-07-01",
      summary: "Vitalize builds software that forecasts hospital patient demand and optimizes staff scheduling for hospital labor and capacity planning.",
      claim: "Vitalize described itself as a Series A company of about 50 people in its Jul 1, 2026 Hacker News hiring post; no round date is given.",
      sourceLabel: "Hacker News hiring post, Jul 1, 2026", sourceUrl: "https://news.ycombinator.com/item?id=48749843",
    },
    {
      slug: "prosper-ai", name: "Prosper AI", sortDate: "2026-04-08",
      summary: "Prosper AI builds AI phone agents for US healthcare tasks such as insurance claims, benefit verification, and scheduling.",
      claim: "Prosper AI's Apr 8, 2026 Hacker News hiring post says its Series A is closed; no amount or close date is given.",
      sourceLabel: "Hacker News hiring post, Apr 8, 2026", sourceUrl: "https://news.ycombinator.com/item?id=47689101",
    },
    {
      slug: "giga", name: "Giga", sortDate: "2026-03-12",
      summary: "Giga builds real-time AI agents for enterprise customer experience and support.",
      claim: "Giga said it had recently raised a 61 million USD Series A in its Mar 12, 2026 Hacker News hiring post; no close date is given.",
      sourceLabel: "Hacker News hiring post, Mar 12, 2026", sourceUrl: "https://news.ycombinator.com/item?id=47358712",
    },
    {
      slug: "allspice", name: "AllSpice", sortDate: "2025-06-23",
      summary: "AllSpice makes collaboration, design review, and automated testing tools for hardware and electrical engineering teams.",
      claim: "AllSpice's Apr 1, 2026 Hacker News hiring post points to its Series A announcement in TechCrunch, published Jun 23, 2025.",
      sourceLabel: "TechCrunch, Jun 23, 2025 (linked from the Hacker News hiring post)",
      sourceUrl: "https://techcrunch.com/2025/06/23/allspices-platform-is-the-github-for-electrical-engineering-teams/",
    },
    {
      slug: "wundergraph", name: "WunderGraph", sortDate: "2025-03-01",
      summary: "WunderGraph provides a platform for teams to design and build digital products, from interface design to API implementation.",
      claim: "A WunderGraph job posting on this site says the company raised its Series A, 7.5 million USD, in March 2025.",
      sourceLabel: "WunderGraph job posting on Startup Jobs USA",
      sourceUrl: "/jobs/wundergraph/vice-president-of-marketing-241dc9bd",
    },
    {
      slug: "datologyai", name: "DatologyAI", sortDate: "",
      summary: "DatologyAI builds data curation software that selects and optimizes training data for machine learning models.",
      claim: "A DatologyAI job posting on this site says the company has raised a total of 57.5 million USD across a seed round and a Series A; no dates are given.",
      sourceLabel: "DatologyAI job posting on Startup Jobs USA",
      sourceUrl: "/jobs/datologyai/software-engineer-data-infrastructure-a2cbccdc",
    },
  ],
  // Verified SEC Form D records (matched by exact issuer name). The daily Form D
  // refresh in this Worker adds or updates records here-shaped entries in KV.
  formD: [
    { slug: "perpay", name: "Perpay", issuer: "Perpay, Inc", form: "D", filed: "2026-11-20", firstSale: "2026-11-05", sold: 21718676, investors: 1, path: "edgar/data/1644247/0001231919-26-001619.txt",
      summary: "Perpay is a Philadelphia fintech and certified B Corp that offers financial products for consumers with subprime credit." },
    { slug: "adaptive-real-estate", name: "Adaptive Real Estate", issuer: "Adaptive Real Estate, Inc.", form: "D", filed: "2026-10-28", firstSale: "2026-07-10", sold: 29999975, investors: 8, path: "edgar/data/1939243/0001231919-26-001504.txt",
      summary: "Adaptive builds AI software for the US construction industry, which the company describes as an agentic operating system for construction." },
    { slug: "modal", name: "Modal", issuer: "Modal Labs, Inc.", form: "D", filed: "2026-10-20", firstSale: "2026-10-01", sold: 601892375, investors: 18, path: "edgar/data/2088132/0002088132-26-000004.txt",
      summary: "Modal runs a serverless cloud that developers use for AI inference, model training, batch jobs, and sandboxes." },
    { slug: "crusoe", name: "Crusoe", issuer: "Crusoe Inc.", form: "D", filed: "2026-09-17", firstSale: "2026-08-31", sold: 3108543889, investors: 108, path: "edgar/data/1924674/0001924674-26-000002.txt",
      summary: "Crusoe builds and operates AI infrastructure, spanning energy and data centers through to cloud compute." },
    { slug: "harvey", name: "Harvey", issuer: "Harvey AI Corp", form: "D", filed: "2026-09-11", firstSale: "2026-08-28", sold: 550299446, investors: 28, path: "edgar/data/1974654/0001974654-26-000003.txt",
      summary: "Harvey builds AI software for legal and professional services work." },
    { slug: "prosper-health", name: "Prosper Health", issuer: "Prosper Health, Inc.", form: "D", filed: "2026-09-10", firstSale: "2026-08-28", sold: 10029002, investors: 6, path: "edgar/data/2052886/0002052886-26-000001.txt",
      summary: "Prosper Health provides insurance-covered mental health services for autistic and neurodivergent adults." },
    { slug: "obsidian-security", name: "Obsidian Security", issuer: "Obsidian Security, Inc.", form: "D", filed: "2026-08-18", firstSale: "2026-07-22", sold: 81463045, investors: 22, path: "edgar/data/2149647/0002149647-26-000001.txt",
      summary: "Obsidian Security provides security for the SaaS applications companies run, such as Microsoft 365 and Salesforce." },
    { slug: "legion-health", name: "Legion Health", issuer: "Legion Health, Inc.", form: "D", filed: "2026-07-01", firstSale: "2026-06-17", sold: 16015934, investors: 79, path: "edgar/data/1916502/0001916502-26-000002.txt",
      summary: "Legion Health runs a psychiatric practice and builds AI software for the operations side of mental health care, including scheduling, intake, and billing." },
    { slug: "prime-intellect", name: "Prime Intellect", issuer: "Prime Intellect, Inc.", form: "D", filed: "2026-07-01", firstSale: "2026-06-03", sold: 82476632, investors: 9, path: "edgar/data/2103990/0001231919-26-000720.txt",
      summary: "Prime Intellect builds an open platform for training and post-training AI models, combining compute, environments, evaluations, and deployment." },
  ],
};

export function edgarIndexUrl(path) {
  // edgar/data/CIK/0001231919-26-001619.txt -> filing index page
  const m = String(path || "").match(/^edgar\/data\/(\d+)\/([\d-]+)\.txt$/);
  if (!m) return "https://www.sec.gov/edgar/search/";
  return `https://www.sec.gov/Archives/edgar/data/${m[1]}/${m[2].replace(/-/g, "")}/${m[2]}-index.htm`;
}

function jobTime(j) {
  return String(j.publishedAt || j.firstSeen || j.lastSeen || "");
}

export function openRolesBySlug(jobs) {
  const map = new Map();
  const seen = new Set();
  for (const j of jobs || []) {
    if ((j.status || "open") !== "open") continue;
    const cs = j.companySlug || "";
    if (!cs || !j.slug) continue;
    const k = cs + "/" + j.slug;
    if (seen.has(k)) continue;
    seen.add(k);
    if (!map.has(cs)) map.set(cs, []);
    map.get(cs).push(j);
  }
  for (const arr of map.values()) arr.sort((a, b) => jobTime(b).localeCompare(jobTime(a)));
  return map;
}

function roleHref(cs, j) {
  return `/jobs/${encodeURIComponent(cs)}/${encodeURIComponent(j.slug)}`;
}
function cleanTitle(t) {
  return String(t || "").replace(/[\u200b\u200c\ufeff]/g, "").replace(/\s+/g, " ").trim();
}

function rolesBlock(slug, roles) {
  const n = roles.length;
  const companyHref = `/companies/${encodeURIComponent(slug)}`;
  const top = [];
  const seenTop = new Set();
  for (const j of roles) {
    const k = (cleanTitle(j.title) + "|" + cleanTitle(j.location)).toLowerCase();
    if (seenTop.has(k)) continue;
    seenTop.add(k);
    top.push(j);
    if (top.length === 3) break;
  }
  const items = top.map((j) => {
    const loc = cleanTitle(j.location);
    return `<li><a href="${roleHref(slug, j)}">${htmlEscape(cleanTitle(j.title))}</a>${loc ? ` <span class="meta">${htmlEscape(loc)}</span>` : ""}</li>`;
  }).join("");
  const more = n > top.length ? ` <a href="${companyHref}">See all ${n} open roles</a>` : ` <a href="${companyHref}">Company page</a>`;
  return `<p><strong>Hiring now: <a href="${companyHref}">${n} open role${n === 1 ? "" : "s"}</a> on Startup Jobs USA.</strong>${more}</p>
      <ul>${items}</ul>`;
}

function entryHtml(rec, roles, fundingHtml) {
  const name = rec.name || rec.slug;
  const lt = rec.ltUrl ? `<p class="meta"><a href="${htmlEscape(rec.ltUrl)}" rel="noopener">Launch profile on LaunchedToday USA</a></p>` : "";
  return `<article class="card" id="${htmlEscape(rec.slug)}">
      <h3><a href="/companies/${encodeURIComponent(rec.slug)}">${htmlEscape(name)}</a></h3>
      ${rolesBlock(rec.slug, roles)}
      <p class="meta">Funding: ${fundingHtml}</p>
      ${rec.summary ? `<p>${htmlEscape(rec.summary)}</p>` : ""}
      ${lt}
    </article>`;
}

function sourceLink(label, url) {
  const href = String(url || "");
  const ext = /^https?:\/\//.test(href) && !href.startsWith(SITE);
  return `<a href="${htmlEscape(href)}"${ext ? ' rel="nofollow noopener"' : ""}>${htmlEscape(label)}</a>`;
}

function formDLine(rec) {
  const parts = [];
  parts.push(`SEC ${rec.form === "D/A" ? "Form D/A (amendment)" : "Form D"} filed ${fmtDate(rec.filed)}`);
  const sold = usd(rec.sold);
  if (sold) parts.push(`amount sold reported on the filing: ${sold}`);
  if (rec.firstSale) parts.push(`first sale ${fmtDate(rec.firstSale)}`);
  const issuer = rec.issuer && rec.issuer.replace(/[.,]/g, "") !== rec.name ? ` (filed by ${htmlEscape(rec.issuer)})` : "";
  return `${htmlEscape(parts.join("; "))}${issuer}. Source: ${sourceLink("SEC EDGAR filing", rec.edgarUrl || edgarIndexUrl(rec.path))}. Series not stated on the filing.`;
}

export function mergeFundedData(kvData) {
  const out = { seriesA: FUNDED_SEED.seriesA.slice(), formD: FUNDED_SEED.formD.slice(), edgarCheckedThrough: "" };
  if (kvData && Array.isArray(kvData.formD)) {
    const bySlug = new Map(out.formD.map((r) => [r.slug, r]));
    for (const r of kvData.formD) {
      if (!r || !r.slug || !r.filed) continue;
      const cur = bySlug.get(r.slug);
      if (!cur || String(r.filed) > String(cur.filed)) bySlug.set(r.slug, { ...(cur || {}), ...r });
    }
    out.formD = [...bySlug.values()];
  }
  if (kvData && kvData.edgarCheckedThrough) out.edgarCheckedThrough = kvData.edgarCheckedThrough;
  return out;
}

export function fundedHiringLists(data, jobs) {
  const rolesBy = openRolesBySlug(jobs);
  const seriesA = (data.seriesA || [])
    .filter((r) => (rolesBy.get(r.slug) || []).length > 0)
    .sort((a, b) => String(b.sortDate || "").localeCompare(String(a.sortDate || "")));
  const seriesSlugs = new Set(seriesA.map((r) => r.slug));
  const formD = (data.formD || [])
    .filter((r) => !seriesSlugs.has(r.slug) && (rolesBy.get(r.slug) || []).length > 0)
    .sort((a, b) => String(b.filed || "").localeCompare(String(a.filed || "")));
  return { seriesA, formD, rolesBy, total: seriesA.length + formD.length };
}

export function renderFundedHiringPage(jobs, data, generatedAtEt) {
  const d = data && Array.isArray(data.seriesA) ? data : mergeFundedData(data);
  const { seriesA, formD, rolesBy, total } = fundedHiringLists(d, jobs);
  const openTotal = [...seriesA, ...formD].reduce((s, r) => s + (rolesBy.get(r.slug) || []).length, 0);
  const robots = total >= FUNDED_MIN_INDEX ? "index,follow" : "noindex,follow";
  const dataDates = [FUNDED_SEED.curatedAt, d.edgarCheckedThrough].filter(Boolean).map(String).sort();
  const lastUpdated = fmtDate(dataDates[dataDates.length - 1] || FUNDED_SEED.curatedAt);
  const asOfLine = generatedAtEt ? ` Job counts are from the Startup Jobs USA catalog as of ${htmlEscape(generatedAtEt)} (America/New_York).` : "";

  const seriesHtml = seriesA.map((r) => entryHtml(r, rolesBy.get(r.slug) || [], `${htmlEscape(r.claim)} Source: ${sourceLink(r.sourceLabel, r.sourceUrl)}.`)).join("\n");
  const formDHtml = formD.map((r) => entryHtml(r, rolesBy.get(r.slug) || [], formDLine(r))).join("\n");

  const listLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: FUNDED_TITLE,
    numberOfItems: total,
    itemListElement: [...seriesA, ...formD].map((r, i) => ({
      "@type": "ListItem", position: i + 1, name: r.name || r.slug, url: `${SITE}/companies/${encodeURIComponent(r.slug)}`,
    })),
  };
  const crumbs = breadcrumbLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: FUNDED_TITLE, path: FUNDED_PAGE_PATH }]);

  const body = `<p class="meta"><a href="/blog">Blog</a> · <a href="/funding">Funding</a></p>
    <h1>${htmlEscape(FUNDED_TITLE)}</h1>
    <p class="lede">Funded startups that are hiring right now. Every company below has open roles on Startup Jobs USA, listed first with links to each posting. The funding line under each entry says exactly what a public source states, and links to it. We do not guess rounds, amounts, or dates.</p>
    <p><strong>Last updated: ${htmlEscape(lastUpdated)}.</strong> ${seriesA.length} hiring compan${seriesA.length === 1 ? "y" : "ies"} with a stated Series A, plus ${formD.length} hiring compan${formD.length === 1 ? "y" : "ies"} with a recent SEC Form D filing, together listing ${openTotal} open roles.${asOfLine}</p>

    <h2>Series A startups with open jobs</h2>
    <p>These companies have a source that names a Series A. Where the source gives no close date, the entry is ordered by the date of the source. Companies are listed only while they have open roles here.</p>
    ${seriesHtml || "<p>No Series A companies with open roles right now.</p>"}

    <h2>Other funded startups hiring now: recent SEC Form D filings</h2>
    <p>Private companies usually file a Form D with the SEC after selling securities to investors. The form reports the amount sold and the date of first sale, but it does not say whether the round was a seed, Series A, or later round, so we do not label these rounds. Entries are ordered by filing date. New SEC Form D filings are checked against this site's hiring companies by a daily refresh.</p>
    ${formDHtml || "<p>No Form D matches with open roles right now.</p>"}

    <h2>How companies get on this list</h2>
    <ul>
      <li>The company must have at least one open job on Startup Jobs USA. Companies without open roles are left off.</li>
      <li>A Series A entry needs a public source that says Series A, such as the company's own Hacker News hiring post or its job posting.</li>
      <li>A Form D entry needs an SEC filing whose issuer name matches the company on this site exactly, after removing legal suffixes such as Inc. or Corp.</li>
      <li>Amounts are shown as reported, in USD, and only when the source gives one.</li>
    </ul>
    <p class="meta">Related: <a href="/funding">funding hub</a> · <a href="/companies">all companies hiring</a> · <a href="/sources">sources and terms</a></p>`;

  return layout({
    title: `${FUNDED_TITLE} | Startup Jobs USA`,
    description: "Funded startups hiring now in the US: open roles first, with one cited funding line per company from Hacker News hiring posts, employer job posts, and SEC Form D filings.",
    path: FUNDED_PAGE_PATH,
    robots,
    jsonLd: [listLd, crumbs],
    body,
  });
}
