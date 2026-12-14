import { SITE, htmlEscape, slugify, companySlug, DEPT_SLUGS, allowsJobPostingSchema, careersUrl, formatEt, isSubstantialDesc, stripHtml } from "./board.js";
import { alertCta, hubFacts, sectorNote, legalJobs, HUB_MIN_OPEN } from "./hubs.js";
import { jobPostingLd, cleanCompany, postedIso, humanizeSlug, renderableDesc, plausibleSalary } from "./jobld.js";
import { METROS, jobsInMetro, jobsInMetroDept, COMBO_MIN_OPEN, openJobs, isSeriesA, isEntryLevelJob, isInternshipJob, hasAiSignal, isEngineeringRole, hasFintechSignal, isRemoteJob, isPmRole, groupCompanies, isEarlyStage, statedBacker } from "./filters.js";

const CSS = `
:root{--bg:#fff;--ink:#0b1220;--muted:#667085;--border:#e6e8ec;--accent:#1d4ed8;--soft:#eff4ff;--green:#067647;--greenbg:#ecfdf3;--warn:#b54708;--warnbg:#fffaeb}
@media (prefers-color-scheme:dark){:root{--bg:#0a0f1c;--ink:#f2f4f7;--muted:#98a2b3;--border:#1f2b44;--accent:#6b8cff;--soft:#162447;--green:#32d583;--greenbg:#052e1b;--warn:#fdb022;--warnbg:#2a1d07}}
*{box-sizing:border-box}body{margin:0;font-family:Plus Jakarta Sans,system-ui,sans-serif;background:var(--bg);color:var(--ink);line-height:1.55}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:980px;margin:0 auto;padding:0 20px}
header{border-bottom:1px solid var(--border);padding:14px 0}header .row{display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.brand{font-weight:800;color:var(--ink);font-size:18px}.brand em{font-style:normal;color:var(--accent)}
nav a{margin-left:14px;color:var(--muted);font-size:14px}
h1{font-size:28px;letter-spacing:-.03em;margin:24px 0 8px}h2{font-size:18px;margin:28px 0 10px}
.lede{color:var(--muted);margin:0 0 22px}.pill{display:inline-block;border:1px solid var(--border);border-radius:999px;padding:2px 8px;font-size:12px;margin-right:6px;color:var(--muted)}
.pill.open{background:var(--greenbg);color:var(--green);border-color:transparent}
.pill.closed{background:var(--warnbg);color:var(--warn);border-color:transparent}
.card{border:1px solid var(--border);border-radius:14px;padding:14px 16px;margin:0 0 10px;background:var(--bg)}
.card h3{margin:0 0 4px;font-size:16px}.meta{color:var(--muted);font-size:13px}
.btn{display:inline-block;background:var(--accent);color:#fff;border-radius:10px;padding:10px 14px;margin-top:12px;font-weight:600}
.btn.ghost{background:transparent;color:var(--accent);border:1px solid var(--border)}
.notice{background:var(--warnbg);border:1px solid var(--border);border-radius:12px;padding:14px 16px;margin:16px 0}
footer{border-top:1px solid var(--border);margin-top:40px;padding:20px 0 32px;color:var(--muted);font-size:13px}
.grid{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
.prose p{margin:0 0 14px}.prose h2{margin:28px 0 10px;font-size:20px}.prose h3{margin:20px 0 8px;font-size:16px}
.prose ul,.prose ol{margin:0 0 14px;padding-left:22px}.prose li{margin:0 0 6px}
.job-body{max-width:760px}.apply-box{margin:14px 0 6px}.job-body p,.job-body li{font-size:15.5px}
.meta-grid{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 18px}
table{width:100%;border-collapse:collapse;margin:12px 0 20px;font-size:14px}
th,td{text-align:left;border-bottom:1px solid var(--border);padding:8px 6px;vertical-align:top}
.hub a.card{color:inherit;display:block}.disclaimer{font-size:13px;color:var(--muted);margin:18px 0}
footer .cols{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:16px}
footer h4{margin:0 0 8px;color:var(--ink);font-size:13px;text-transform:uppercase;letter-spacing:.04em}
footer a{display:block;margin:0 0 6px;color:var(--muted)}
nav a{margin-left:12px}
@media(max-width:720px){nav a{margin-left:8px;font-size:13px}}
.cta{border:1px solid var(--border);background:var(--soft);border-radius:16px;padding:18px 20px;margin:16px 0}
.cta strong{display:block;font-size:18px;line-height:1.3}
.cta .meta{display:block;margin:6px 0 14px;font-size:14px}
a.cta-btn{display:inline-flex;align-items:center;justify-content:center;background:var(--accent);color:#fff;padding:16px 28px;border-radius:12px;font-weight:800;font-size:18px;line-height:1.2;text-decoration:none;min-height:52px;letter-spacing:-.01em}
a.cta-btn:hover{filter:brightness(1.07);text-decoration:none;color:#fff}
@media(max-width:720px){a.cta-btn{display:flex;width:100%;padding:18px 22px}}
`;

export function layout({ title, description, path, robots, jsonLd, body, canonical }) {
  const can = canonical || SITE + path;
  const robotsTag = robots ? `<meta name="robots" content="${htmlEscape(robots)}" />` : `<meta name="robots" content="index,follow" />`;
  const blocks = jsonLd == null ? [] : Array.isArray(jsonLd) ? jsonLd : [jsonLd];
  const ld = blocks.map((obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`).join("\n");
  return `<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${htmlEscape(title)}</title>
<meta name="description" content="${htmlEscape(description)}" />
<link rel="canonical" href="${htmlEscape(can)}" />
${robotsTag}
<meta property="og:title" content="${htmlEscape(title)}" />
<meta property="og:description" content="${htmlEscape(description)}" />
<meta property="og:url" content="${htmlEscape(can)}" />
<meta property="og:type" content="website" />
<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>${CSS}</style>
${ld}
<script src="/alert-attr.js"></script>
<script src="/amplitude.js" defer></script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-44W73Y28SY"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-44W73Y28SY');
</script>
<script src="/funnel.js" defer></script>
</head>
<body>
<header><div class="wrap row">
  <a class="brand" href="/">Startup Jobs <em>USA</em></a>
  <nav>
    <a href="/">Jobs</a>
    <a href="/companies">Companies</a>
    <a href="/roles">Roles</a>
    <a href="/locations">Locations</a>
    <a href="/industries">Industries</a>
    <a href="/funding">Funding</a>
    <a href="/guides">Guides</a>
    <a href="/blog">Blog</a>
    <a href="/sources">Sources</a>
  </nav>
</div></header>
<main class="wrap">${body}</main>
<footer><div class="wrap">
  <div class="cols">
    <div><h4>Explore</h4>
      <a href="/">Open jobs</a><a href="/companies">Companies</a><a href="/roles">Jobs by role</a>
      <a href="/locations">Locations</a><a href="/locations/remote">Remote (US)</a>
      <a href="/roles/legal">Legal &amp; compliance jobs</a>
      <a href="/alerts">Free job alerts</a>
      <a href="/guides/startup-internships">Startup internships</a>
      <a href="/guides/startup-jobs-with-no-experience">Jobs with no experience</a></div>
    <div><h4>Industries</h4>
      <a href="/industries">Industry jobs</a>
      <a href="/industries/ai-startups-hiring-engineers">AI engineering</a>
      <a href="/industries/remote-fintech-startup-jobs">Remote fintech</a>
      <a href="/industries/highest-paying-startup-sales-jobs">Sales (stated pay)</a>
      <a href="/industries/product-management-careers">Product management</a></div>
    <div><h4>Funding &amp; guides</h4>
      <a href="/funding">Funding and profiles</a>
      <a href="/funding/newly-funded-hiring">Newly funded hiring</a>
      <a href="/guides">Career guides</a>
      <a href="/guides/startup-equity-and-stock-options">Startup equity</a>
      <a href="/blog">Blog</a></div>
    <div><h4>About</h4>
      <a href="/sources">Sources and terms</a>
      <a href="/blog/startup-jobs-that-pay-over-150k">Jobs over $150k (stated)</a>
      <p style="margin:10px 0 0">USA-only roles from official boards and attributed public feeds. Closed roles stay in the archive and are labeled. We never invent salaries, funding, or job facts.</p></div>
  </div>
</div></footer>
</body></html>`;
}

function jobHref(j) {
  return `/jobs/${encodeURIComponent(j.companySlug || companySlug(j.company))}/${encodeURIComponent(j.slug)}`;
}

export function breadcrumbLd(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: SITE + it.path,
    })),
  };
}

export function crumbsHtml(items) {
  return `<nav class="meta" aria-label="Breadcrumb">${items.map((it, i) => {
    const last = i === items.length - 1;
    return last ? `<span>${htmlEscape(it.name)}</span>` : `<a href="${htmlEscape(it.path)}">${htmlEscape(it.name)}</a> · `;
  }).join("")}</nav>`;
}

export function cityRoleLinks(jobs, metro, minOpen = COMBO_MIN_OPEN) {
  const links = [];
  for (const [dept, slug] of Object.entries(DEPT_SLUGS)) {
    const n = jobsInMetroDept(jobs, metro, dept).length;
    if (n < minOpen) continue;
    const label = metro.slug === "remote"
      ? `Remote ${dept.toLowerCase()} jobs`
      : `${dept} jobs in ${metro.name}`;
    links.push(`<a class="card" href="/locations/${metro.slug}/${slug}"><h3>${htmlEscape(label)}</h3><div class="meta">${n} open role${n === 1 ? "" : "s"}</div></a>`);
  }
  return links;
}

export function roleCityLinks(jobs, dept, minOpen = COMBO_MIN_OPEN) {
  const links = [];
  for (const metro of METROS) {
    const n = jobsInMetroDept(jobs, metro, dept).length;
    if (n < minOpen) continue;
    const label = metro.slug === "remote"
      ? `Remote ${dept.toLowerCase()} jobs (USA)`
      : `${dept} jobs in ${metro.name}`;
    links.push(`<a class="card" href="/locations/${metro.slug}/${DEPT_SLUGS[dept]}"><h3>${htmlEscape(label)}</h3><div class="meta">${n} open</div></a>`);
  }
  return links;
}

export function jobCard(j) {
  const st = j.status === "closed" ? `<span class="pill closed">Closed</span>` : `<span class="pill open">Open</span>`;
  const src = j.source ? `<span class="pill">${htmlEscape(j.source)}</span>` : "";
  const when = j.status === "closed"
    ? `Last seen ${htmlEscape((j.lastSeen || "").slice(0, 10))}`
    : ((j.publishedAt || j.firstSeen) ? `Posted ${htmlEscape(String(j.publishedAt || j.firstSeen).slice(0, 10))}` : "");
  const pay = j.salText && plausibleSalary(j) ? `<span class="pill">${htmlEscape(j.salText)} (stated)</span>` : "";
  const co = j.companySlug ? `/companies/${encodeURIComponent(j.companySlug)}` : "";
  const coName = cleanCompany(j.company, j.companySlug);
  const coLink = co ? `<a href="${co}">${htmlEscape(coName)}</a>` : htmlEscape(coName);
  return `<article class="card">
    <h3><a href="${jobHref(j)}">${htmlEscape(j.title)}</a></h3>
    <div class="meta">${coLink} · ${htmlEscape(j.location || "")} · ${htmlEscape(j.workplace || "")} ${st} ${src} ${pay}</div>
    <div class="meta">${htmlEscape(when)}</div>
  </article>`;
}

export function renderCompaniesIndex(groups, generatedAtEt) {
  const cards = groups.map((g) => {
    const open = g.open || 0, closed = g.closed || 0;
    return `<a class="card" href="/companies/${encodeURIComponent(g.slug)}"><h3>${htmlEscape(cleanCompany(g.company, g.slug))} jobs</h3><div class="meta">${open} open · ${closed} archived</div></a>`;
  }).join("");
  const thin = groups.length === 0;
  const companyCount = groups.length;
  const openCount = groups.reduce((n, g) => n + (g.open || 0), 0);
  return layout({
    title: `Startup Companies Hiring in the USA: ${companyCount} Employers, ${openCount} Open Jobs | Startup Jobs USA`,
    description: `${companyCount} USA startup employers with ${openCount} open roles, plus archived postings, from official hiring boards and attributed public feeds.`,
    path: "/companies",
    robots: thin ? "noindex,follow" : "index,follow",
    body: `${crumbsHtml([{name:"Home",path:"/"},{name:"Companies",path:"/companies"}])}<h1>Startup companies hiring in the USA</h1><p class="lede">${companyCount} startup compan${companyCount===1?"y":"ies"} with ${openCount} open official role${openCount===1?"":"s"}, plus archived listings, in this snapshot. See also <a href="/blog/startups-that-recently-raised-series-a-funding">startups that recently raised Series A funding</a>. Snapshot ${htmlEscape(generatedAtEt || "")}.</p><div class="grid">${cards || "<p>No companies in the archive yet.</p>"}</div>`,
  });
}

export function renderCompanyPage(companyRaw, jobs, generatedAtEt, opts = {}) {
  const slug = opts.slug || companySlug(companyRaw);
  const company = cleanCompany(companyRaw, slug);
  const byNew = (a, b) => String(b.publishedAt || b.firstSeen || "").localeCompare(String(a.publishedAt || a.firstSeen || ""));
  const open = jobs.filter((j) => j.status === "open").sort(byNew);
  const closed = jobs.filter((j) => j.status !== "open").sort((a, b) => String(b.closedAt || b.lastSeen || "").localeCompare(String(a.closedAt || a.lastSeen || "")));
  const careers = careersUrl(companyRaw, jobs);
  const path = `/companies/${slug}`;
  const n = open.length;
  const depts = {};
  for (const j of open) depts[j.dept || "Operations"] = (depts[j.dept || "Operations"] || 0) + 1;
  const deptLine = Object.entries(depts).sort((a, b) => b[1] - a[1]).map(([d, c]) => `${htmlEscape(d)} (${c})`).join(" · ");
  const remoteN = open.filter(isRemoteJob).length;
  const newest = open[0] ? String(open[0].publishedAt || open[0].firstSeen || "").slice(0, 10) : "";
  const manualCo = jobs.length > 0 && jobs.every((j) => j && j.manual);
  const trail = [{ name: "Home", path: "/" }, { name: "Companies", path: "/companies" }, { name: company, path }];
  const lede = n && manualCo
    ? `${htmlEscape(company)} searches by DRV Staffing: <strong>${n}</strong> open job${n === 1 ? "" : "s"} in the USA. The hiring organization is not named. Updated ${htmlEscape(generatedAtEt || "daily")}.`
    : n
    ? `${htmlEscape(company)} has <strong>${n}</strong> open job${n === 1 ? "" : "s"} in the USA${remoteN ? `, ${remoteN} of them remote` : ""}, from its official hiring board. ${deptLine ? `Teams hiring: ${deptLine}.` : ""} ${newest ? `Newest posting: ${htmlEscape(newest)}.` : ""} Updated ${htmlEscape(generatedAtEt || "daily")}.`
    : `${htmlEscape(company)} has no open USA roles in our latest check (updated ${htmlEscape(generatedAtEt || "daily")}). Past postings are kept below for reference.`;
  const body = `${crumbsHtml(trail)}
    <h1>${htmlEscape(company)} Jobs${n ? `${manualCo ? ", " : " — "}${n} Open Role${n === 1 ? "" : "s"}` : ""}</h1>
    <p class="lede">${lede}</p>
    ${alertCta({ label: "startup", kw: company })}
    ${n ? hubFacts(open, { showDepts: true, showCities: true }) : ""}
    ${manualCo ? "" : `<p class="meta"><a href="${htmlEscape(careers)}" rel="noopener nofollow">${htmlEscape(company)} official careers page</a></p>`}
    ${jobs.some((j) => isSeriesA(j.stage)) ? `<p class="meta">A source labels this company Series A. See <a href="/blog/startups-that-recently-raised-series-a-funding">startups that recently raised Series A funding</a>.</p>` : ""}
    <h2>Open jobs at ${htmlEscape(company)}</h2>${n ? open.map(jobCard).join("") : `<p>No open roles right now. <a href="/alerts" data-alert-src="company" data-alert-kw="${htmlEscape(company)}">Get an email when ${htmlEscape(company)} posts a new job</a>, or browse <a href="/">all open startup jobs</a>.</p>`}
    ${closed.length ? `<h2>Past ${htmlEscape(company)} jobs (no longer accepting applications)</h2>${closed.slice(0, 30).map(jobCard).join("")}${closed.length > 30 ? `<p class="meta">Showing the 30 most recent of ${closed.length} past postings.</p>` : ""}` : ""}
    ${manualCo ? `<p class="meta">To apply, contact <strong>Daniel Vahab</strong>, President, DRV Staffing, <a href="mailto:daniel@drvstaffing.com">daniel@drvstaffing.com</a>, 561-414-9715. Startup Jobs USA never takes applications or fees.</p>` : `<p class="meta">Every listing links to ${htmlEscape(company)}'s official posting. Startup Jobs USA never takes applications or fees.</p>`}`;
  const org = { "@context": "https://schema.org", "@type": "Organization", name: company, url: careers };
  return layout({
    title: n ? `${company} Jobs: ${n} Open Role${n === 1 ? "" : "s"} (Hiring Now) | Startup Jobs USA` : `${company} Jobs (No Open Roles Right Now) | Startup Jobs USA`,
    description: n
      ? `Jobs at ${company}: ${n} open role${n === 1 ? "" : "s"}${remoteN ? ` (${remoteN} remote)` : ""}${deptLine ? ` in ${Object.keys(depts).slice(0, 3).join(", ").toLowerCase()}` : ""}. Official postings, updated daily. Apply direct.`
      : `${company} has no open USA roles right now. See past postings and set a free alert for new ${company} jobs.`,
    path,
    robots: n ? "index,follow" : "noindex,follow",
    jsonLd: [org, breadcrumbLd(trail)],
    body,
  });
}

export function renderRolesIndex(counts, generatedAtEt, extra = {}) {
  const cards = Object.entries(DEPT_SLUGS).map(([name, slug]) => {
    const c = counts[name] || { open: 0, closed: 0 };
    return `<a class="card" href="/roles/${slug}"><h3>${htmlEscape(name)}</h3><div class="meta">${c.open} open · ${c.closed} archived</div></a>`;
  }).join("") + (extra.legal ? `<a class="card" href="/roles/legal"><h3>Legal &amp; compliance</h3><div class="meta">${extra.legal} open</div></a>` : "")
    + `<a class="card" href="/guides/startup-internships"><h3>Internships</h3><div class="meta">${extra.interns != null ? extra.interns + " open" : "Intern and co-op roles"}</div></a>`
    + `<a class="card" href="/guides/startup-jobs-with-no-experience"><h3>Entry-level</h3><div class="meta">${extra.entry != null ? extra.entry + " open" : "Junior and new-grad roles"}</div></a>`;
  return layout({
    title: "Startup jobs by role in the USA — Startup Jobs USA",
    description: "Browse official USA startup jobs by role, including engineering, product, design, sales, marketing, data, and operations.",
    path: "/roles",
    body: `${crumbsHtml([{name:"Home",path:"/"},{name:"Roles",path:"/roles"}])}<h1>Startup jobs by role</h1><p class="lede">Official USA startup roles grouped by department. Snapshot ${htmlEscape(generatedAtEt || "")}.</p>${alertCta({ label: "startup" })}<div class="grid">${cards}</div><p class="meta">Browse by place: <a href="/locations">US cities and states</a> · <a href="/locations/remote">remote US</a></p>`,
  });
}

export function renderRolePage(dept, jobs, generatedAtEt) {
  const slug = DEPT_SLUGS[dept] || slugify(dept);
  const open = jobs.filter((j) => j.status === "open");
  const closed = jobs.filter((j) => j.status !== "open");
  const thin = jobs.length === 0;
  const cityCards = roleCityLinks(open, dept);
  const cityBlock = cityCards.length
    ? `<h2>${htmlEscape(dept)} jobs by US city</h2><div class="grid">${cityCards.join("")}</div>`
    : "";
  const trail = [{name:"Home",path:"/"},{name:"Roles",path:"/roles"},{name:`${dept} jobs`,path:`/roles/${slug}`}];
  return layout({
    title: `Startup ${dept} Jobs in the USA: ${open.length.toLocaleString("en-US")} Open Roles (Remote & On-site) | Startup Jobs USA`,
    description: `${open.length.toLocaleString("en-US")} open startup ${dept.toLowerCase()} jobs in the USA, remote and on-site, by city. Direct links to official company postings, updated daily. Free email alerts.`,
    path: `/roles/${slug}`,
    robots: thin ? "noindex,follow" : "index,follow",
    jsonLd: breadcrumbLd(trail),
    body: `${crumbsHtml(trail)}<h1>Startup ${htmlEscape(dept.toLowerCase())} jobs in the USA</h1>
      <p class="lede"><strong>${open.length.toLocaleString("en-US")} open startup ${htmlEscape(dept.toLowerCase())} jobs</strong> from official company hiring boards, remote and on-site across the US (${closed.length.toLocaleString("en-US")} archived). Snapshot ${htmlEscape(generatedAtEt || "")}.</p>
      ${alertCta({ label: dept.toLowerCase(), dept })}
      ${sectorNote(dept)}
      ${hubFacts(open)}
      ${cityBlock}
      <h2>Open</h2>${open.length ? open.slice(0, 200).map(jobCard).join("") : "<p>No open roles in this category right now.</p>"}
      <h2>Recently closed</h2>${closed.length ? closed.slice(0, 25).map(jobCard).join("") : "<p>No archived roles in this category yet.</p>"}`,
  });
}

function fmtDate(iso) {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "";
  return new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });
}

function refCard(r) {
  return `<article class="card"><h3><a href="/jobs/${encodeURIComponent(r.cs)}/${encodeURIComponent(r.s)}">${htmlEscape(r.t)}</a></h3><div class="meta"><a href="/companies/${encodeURIComponent(r.cs)}">${htmlEscape(r.c)}</a> · ${htmlEscape(r.l || "")}${r.p ? ` · Posted ${htmlEscape(fmtDate(r.p))}` : ""}</div></article>`;
}

/** Similar open jobs from other companies (precomputed pool keyed by dept|metro). */
function poolPicks(job, simPool, limit = 6) {
  if (!simPool) return [];
  const dept = job.dept || "Operations";
  const metros = METROS.filter((m) => jobsInMetro([{ ...job, status: "open" }], m).length).map((m) => m.slug);
  const keys = [...metros.filter((s) => s !== "remote").map((s) => dept + "|" + s), ...(metros.includes("remote") ? [dept + "|remote"] : []), dept + "|"];
  const out = [];
  const seen = new Set([job.companySlug + "/" + job.slug]);
  for (const k of keys) {
    for (const r of simPool[k] || []) {
      const id = r.cs + "/" + r.s;
      if (seen.has(id) || r.cs === job.companySlug) continue;
      seen.add(id); out.push(r);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export function renderJobPage(job, allForCompany, related, opts = {}) {
  const closed = job.status === "closed";
  const company = cleanCompany(opts.companyName || job.company, job.companySlug);
  const cslug = job.companySlug;
  // Manual DRV Staffing listings: no "official posting" apply button; show Daniel's contact line instead.
  const manual = !!job.manual;
  const contactHtml = manual
    ? `<strong>${htmlEscape(job.contactName || "Daniel Vahab")}</strong>, ${htmlEscape(job.contactTitle || "President")}, ${htmlEscape(job.contactCompany || "DRV Staffing")}, <a href="mailto:${htmlEscape(job.contactEmail || "daniel@drvstaffing.com")}">${htmlEscape(job.contactEmail || "daniel@drvstaffing.com")}</a>, <a href="tel:${htmlEscape(String(job.contactPhone || "561-414-9715").replace(/\D/g, ""))}">${htmlEscape(job.contactPhone || "561-414-9715")}</a>`
    : "";
  const path = `/jobs/${cslug}/${job.slug}`;
  const loc = job.location || (job.workplace === "Remote" ? "Remote (US)" : "United States");
  const postedIsoStr = postedIso(job);
  const posted = fmtDate(postedIsoStr);
  const last = fmtDate(job.lastSeen);
  const careers = careersUrl(job.company, allForCompany || [job]);
  const applyUrl = job.applyUrl || job.sourceUrl || careers;
  const applyLabel = job.sourceKind === "ats" ? `Apply on ${company}'s official posting` : `View the official posting (${job.source || "source"})`;
  const fullHtml = renderableDesc(job.descHtml);
  const sal = plausibleSalary(job);
  const pay = sal ? (job.salText && /\d/.test(job.salText) && /[–-]|to/.test(job.salText) ? job.salText : `$${Math.round(sal.min / 1000)}k–$${Math.round(sal.max / 1000)}k`) : "";
  const title = closed
    ? `${job.title} at ${company} (No Longer Accepting Applications) | Startup Jobs USA`
    : manual
    ? `${job.title} at ${company}, ${loc.split(/[;|]/)[0].trim()}${pay ? ", " + pay : ""} | Startup Jobs USA`
    : `${job.title} at ${company} — ${loc.split(/[;|]/)[0].trim()}${pay ? " · " + pay : ""} | Startup Jobs USA`;
  const description = closed
    ? `${company} is no longer accepting applications for ${job.title}. See similar open ${job.dept || "startup"} jobs and ${company}'s current openings.`
    : manual
    ? `${company} search: ${job.title} (${loc.split(/[;|]/)[0].trim()}).${pay ? " Pay: " + pay + "." : ""} Posted ${posted || "recently"}. Contact ${job.contactName || "Daniel Vahab"}, ${job.contactTitle || "President"}, ${job.contactCompany || "DRV Staffing"}.`
    : `${company} is hiring a ${job.title} (${loc.split(/[;|]/)[0].trim()}).${pay ? " Pay: " + pay + " (stated)." : ""} Posted ${posted || "recently"}. Apply on the official posting.`;

  const { ld } = closed ? { ld: null } : jobPostingLd(job, { descHtml: fullHtml, company });
  const sameCoOpen = (allForCompany || []).filter((j) => j.status === "open" && j.slug !== job.slug);
  const picks = poolPicks(job, opts.simPool, 6);
  const relatedSame = (related || []).filter((j) => (j.status || "open") === "open" && j.slug !== job.slug).slice(0, 4);

  const applyBlock = manual && !closed
    ? `<div class="apply-box"><p><strong>How to apply:</strong> Contact ${contactHtml}.</p>
       <p class="meta">This is a confidential search by DRV Staffing. Startup Jobs USA does not collect applications or charge anything.</p></div>`
    : closed
    ? `<div class="notice" role="status"><strong>No longer accepting applications.</strong> This ${htmlEscape(company)} role left the employer's official hiring feed${job.closedAt ? ` on ${htmlEscape(fmtDate(job.closedAt))}` : ""}. It was first seen ${htmlEscape(fmtDate(job.firstSeen) || "—")} and last seen ${htmlEscape(last || "—")}. Do not apply here; browse the similar open roles below or ${htmlEscape(company)}'s current openings.</div>`
    : `<div class="apply-box"><a class="cta-btn" href="${htmlEscape(applyUrl)}" rel="noopener nofollow" target="_blank">${htmlEscape(applyLabel)}</a>
       <p class="meta">You apply directly with ${htmlEscape(company)}. Startup Jobs USA does not collect applications or charge anything.</p></div>`;

  const descBlock = closed ? "" : (fullHtml
    ? `<h2>About the role</h2><div class="job-body">${fullHtml}</div>`
    : `<h2>About the role</h2><p>${htmlEscape(job.desc || "")}</p><p class="meta">The full description is on the official posting.</p>`);

  const deptSlug = DEPT_SLUGS[job.dept] || "";
  const metroHits = METROS.filter((m) => jobsInMetro([{ ...job, status: "open" }], m).length);
  const browse = [
    deptSlug ? `<a href="/roles/${deptSlug}">${htmlEscape(job.dept)} jobs</a>` : "",
    ...metroHits.slice(0, 3).map((m) => deptSlug
      ? `<a href="/locations/${m.slug}/${deptSlug}">${htmlEscape(m.slug === "remote" ? `Remote ${String(job.dept).toLowerCase()} jobs` : `${job.dept} jobs in ${m.name}`)}</a>`
      : `<a href="/locations/${m.slug}">${htmlEscape(m.slug === "remote" ? "Remote US jobs" : `Startup jobs in ${m.name}`)}</a>`),
    `<a href="/companies/${encodeURIComponent(cslug)}">All ${htmlEscape(company)} jobs</a>`,
  ].filter(Boolean);

  const trail = [
    { name: "Home", path: "/" },
    { name: "Companies", path: "/companies" },
    { name: company, path: `/companies/${cslug}` },
    { name: job.title, path },
  ];
  const schemas = [breadcrumbLd(trail)];
  if (ld) schemas.unshift(ld);

  const similarHtml = picks.length || relatedSame.length
    ? `<h2>${closed ? "Similar open jobs" : "Similar jobs"}</h2>${picks.map(refCard).join("")}${relatedSame.map(jobCard).join("")}`
    : "";
  const moreCo = sameCoOpen.length
    ? `<h2>More open jobs at ${htmlEscape(company)} (${sameCoOpen.length})</h2>${sameCoOpen.slice(0, 8).map(jobCard).join("")}${sameCoOpen.length > 8 ? `<p><a href="/companies/${encodeURIComponent(cslug)}">See all ${sameCoOpen.length} ${htmlEscape(company)} jobs</a></p>` : ""}`
    : "";

  const body = `${crumbsHtml(trail)}
    <h1>${htmlEscape(job.title)}</h1>
    <p class="meta"><a href="/companies/${encodeURIComponent(cslug)}"><strong>${htmlEscape(company)}</strong></a> · ${htmlEscape(loc)}${job.dept ? " · " + htmlEscape(job.dept) : ""}</p>
    <div class="meta-grid">
      ${closed ? '<span class="pill closed">No longer accepting applications</span>' : '<span class="pill open">Accepting applications</span>'}
      ${job.workplace ? `<span class="pill">${htmlEscape(job.workplace)}</span>` : ""}
      ${job.type ? `<span class="pill">${htmlEscape(job.type)}</span>` : ""}
      ${job.level ? `<span class="pill">${htmlEscape(job.level)}</span>` : ""}
      ${pay ? `<span class="pill">${htmlEscape(pay)} (stated)</span>` : `<span class="pill">Pay not stated</span>`}
    </div>
    <p class="meta"><strong>Posted:</strong> <time datetime="${htmlEscape(postedIsoStr)}">${htmlEscape(posted || "—")}</time>${last ? ` · <strong>Last checked:</strong> <time datetime="${htmlEscape(job.lastSeen)}">${htmlEscape(last)}</time>` : ""} · Source: ${htmlEscape(job.source || "")}</p>
    ${applyBlock}
    ${closed ? similarHtml + moreCo : ""}
    ${descBlock}
    ${closed ? "" : manual ? `<h2>How to apply</h2><p>Contact ${contactHtml}.</p>` : `<h2>How to apply</h2><p>Apply on ${htmlEscape(company)}'s official posting. Always confirm pay, location, and eligibility there.</p><p><a class="btn" href="${htmlEscape(applyUrl)}" rel="noopener nofollow" target="_blank">${htmlEscape(applyLabel)}</a></p>`}
    ${alertCta({ label: job.dept ? String(job.dept).toLowerCase() : "startup", dept: job.dept || "", remote: job.workplace === "Remote" })}
    ${closed ? "" : similarHtml + moreCo}
    <p class="meta">Browse: ${browse.join(" · ")}</p>
    ${manual ? `<p class="disclaimer">This is a confidential search conducted by DRV Staffing. The hiring organization is not named. We do not invent salary, location, or requirements.</p>` : `<p class="disclaimer">Facts on this page come from ${htmlEscape(company)}'s official posting (${htmlEscape(job.source || "")}). We do not invent salary, location, or requirements.</p>`}`;

  return layout({
    title, description, path,
    robots: closed ? "noindex,follow" : "index,follow",
    jsonLd: schemas, body,
  });
}

/** A job URL we no longer have a record for: keep it live (never 404), point to open jobs. */
export function renderArchivedJobPage(cslug, jslug, companyName, openForCompany, simPool) {
  const company = cleanCompany(companyName || humanizeSlug(cslug), cslug);
  const t = humanizeSlug(jslug);
  const path = `/jobs/${cslug}/${jslug}`;
  const open = (openForCompany || []).filter((j) => j.status === "open");
  const picks = [];
  for (const k of Object.keys(simPool || {}).filter((k) => k.endsWith("|"))) picks.push(...(simPool[k] || []).slice(0, 1));
  const trail = [{ name: "Home", path: "/" }, { name: "Companies", path: "/companies" }, { name: company, path: `/companies/${cslug}` }, { name: t, path }];
  const body = `${crumbsHtml(trail)}
    <h1>${htmlEscape(t)}</h1>
    <p class="meta">${htmlEscape(company)}</p>
    <div class="notice" role="status"><strong>No longer accepting applications.</strong> This role was removed from the employer's official hiring feed and is kept here for reference. Browse ${htmlEscape(company)}'s open roles or similar jobs below.</div>
    ${alertCta({ label: "startup" })}
    ${open.length ? `<h2>Open jobs at ${htmlEscape(company)} (${open.length})</h2>${open.slice(0, 10).map(jobCard).join("")}` : ""}
    ${picks.length ? `<h2>Open startup jobs</h2>${picks.slice(0, 8).map(refCard).join("")}` : ""}
    <p class="meta"><a href="/">All open startup jobs</a> · <a href="/companies/${encodeURIComponent(cslug)}">${htmlEscape(company)} jobs</a></p>`;
  return layout({
    title: `${t} at ${company} (No Longer Accepting Applications) | Startup Jobs USA`,
    description: `${company} is no longer accepting applications for this role. See ${company}'s open jobs and similar startup jobs.`,
    path, robots: "noindex,follow", jsonLd: breadcrumbLd(trail), body,
  });
}

export function renderSourcesPage() {
  const body = `<h1>Sources and terms</h1>
    <p class="lede">Startup Jobs USA only uses official public employer APIs and public feeds whose terms allow reuse with attribution. Every listing links back to the original posting and names its source. USA-only (remote-US counts). No invented roles or salaries.</p>
    <h2>Employer hiring boards</h2>
    <p>Public job-board APIs from Greenhouse, Ashby, Lever, Workable, SmartRecruiters, Recruitee, BambooHR, Teamtailor, Breezy, Pinpoint, Rippling, and Gem. Core companies are fetched every refresh cycle. Many more early-stage boards are discovered from official Hacker News “Who is hiring” threads (Algolia API) when comments include those board URLs, then verified against the official ATS API before jobs are stored. Listings always link back to the company’s official posting and name the source. Company size or stage is shown only when a source states it (for example a YC batch mentioned in an HN post).</p>
    <h2>Attributed public feeds</h2>
    <ul>
      <li><strong>Hacker News</strong> — official Algolia/Firebase API, monthly “Who is hiring” threads. Listings link to the HN comment.</li>
      <li><strong>Remotive</strong> — public API. Each Remotive role links to its Remotive URL and names Remotive as the source. Remotive listings are not submitted to Google Jobs or other third-party job boards.</li>
      <li><strong>Remote OK</strong> — public API. Each role links with a followed link to its Remote OK URL and names Remote OK as the source. The Remote OK logo is not used.</li>
      <li><strong>We Work Remotely</strong> — official public RSS. Links and attribution go back to We Work Remotely.</li>
      <li><strong>Himalayas</strong> — official public RSS (latest 100 jobs), with a link to the Himalayas posting and Himalayas named as the source. Himalayas jobs are not syndicated onward to other aggregators or Google Jobs.</li>
      <li><strong>Jobicy</strong> — public API. Listings preserve the Jobicy URL. Jobs powered by Jobicy.</li>
    </ul>
    <h2>Not used</h2>
    <p>LinkedIn, Wellfound, Indeed, Glassdoor, and Crunchbase are not scraped or reused. Arbeitnow is not used (terms appear to restrict public display, and the board is Germany-focused). The YC directory website and api.ycombinator.com are not fetched (the API’s robots.txt disallows all user-agents). Product Hunt is not used (official API requires a key). SEC Form D filings are public, but we do not match company names to EDGAR filings automatically (false positives are too easy, and the lookup would not fit the free-plan request budget). Funding amounts, investors, and raise dates are shown only when a source already in our data states them, with an as-of date. Stage labels such as Seed, Series A, or a YC batch appear only when the source stated them (for example a Hacker News hiring comment).</p>`;
  return layout({
    title: "Sources and terms — Startup Jobs USA",
    description: "Official public APIs and feeds used by Startup Jobs USA, with attribution rules and sources that are not used.",
    path: "/sources",
    body,
  });
}

const FUNDING_WELL_KNOWN = new Set(["Stripe","Notion","Airtable","Discord","OpenAI","Anthropic","Ramp","Linear","Perplexity","Harvey","Mercury","Gusto"]);

export function buildSitemap(openHomeLastmod, companies, jobs, plan = null) {
  const urls = [];
  const add = (loc, lastmod, changefreq, priority) => {
    urls.push(`  <url><loc>${SITE}${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}<changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`);
  };
  const ymd = (s) => (s ? String(s).slice(0, 10) : openHomeLastmod);
  const open = openJobs(jobs);
  add("/", openHomeLastmod, "hourly", "1.0");
  add("/companies", openHomeLastmod, "daily", "0.8");
  add("/roles", openHomeLastmod, "daily", "0.8");
  add("/sources", openHomeLastmod, "weekly", "0.4");
  add("/guides", openHomeLastmod, "weekly", "0.7");
  if (open.filter(isEntryLevelJob).length) add("/guides/startup-jobs-with-no-experience", openHomeLastmod, "daily", "0.7");
  if (open.filter(isInternshipJob).length) add("/guides/startup-internships", openHomeLastmod, "daily", "0.8");
  add("/guides/startup-equity-and-stock-options", openHomeLastmod, "weekly", "0.7");
  add("/industries", openHomeLastmod, "daily", "0.7");
  if (open.filter((j) => hasAiSignal(j) && isEngineeringRole(j)).length) add("/industries/ai-startups-hiring-engineers", openHomeLastmod, "daily", "0.7");
  if (open.filter((j) => hasFintechSignal(j) && isRemoteJob(j)).length) add("/industries/remote-fintech-startup-jobs", openHomeLastmod, "daily", "0.7");
  add("/industries/highest-paying-startup-sales-jobs", openHomeLastmod, "daily", "0.7");
  if (open.filter(isPmRole).length) add("/industries/product-management-careers", openHomeLastmod, "daily", "0.7");
  add("/funding", openHomeLastmod, "daily", "0.7");
  add("/funding/raised-this-month", openHomeLastmod, "daily", "0.6");
  // Thin-page rule for the funding siblings: fewer than 10 listed companies -> noindex and not in the sitemap.
  const openCos = groupCompanies(open);
  if (openCos.filter((c) => isEarlyStage(c.stage)).length >= 10) add("/funding/newly-funded-hiring", openHomeLastmod, "daily", "0.7");
  if (openCos.filter((c) => statedBacker(c.stage)).length >= 10) add("/funding/backed-by-major-vc", openHomeLastmod, "daily", "0.7");
  if (openCos.filter((c) => isEarlyStage(c.stage) && !FUNDING_WELL_KNOWN.has(c.company)).length >= 10) add("/funding/emerging-american-startups", openHomeLastmod, "daily", "0.7");
  add("/blog", openHomeLastmod, "weekly", "0.7");
  add("/blog/best-startups-to-work-for-in-america", openHomeLastmod, "weekly", "0.7");
  add("/blog/startup-jobs-that-pay-over-150k", openHomeLastmod, "daily", "0.7");
  add("/blog/how-to-find-startup-jobs-before-everyone-else", openHomeLastmod, "weekly", "0.7");
  add("/blog/working-at-a-startup-vs-a-big-corporation", openHomeLastmod, "weekly", "0.6");
  add("/blog/do-startup-employees-get-equity", openHomeLastmod, "weekly", "0.6");
  add("/blog/best-cities-for-startup-jobs-in-america", openHomeLastmod, "daily", "0.7");
  add("/blog/highest-paying-startup-engineering-jobs", openHomeLastmod, "daily", "0.7");
  add("/blog/best-fintech-startups-to-work-for", openHomeLastmod, "daily", "0.7");
  add("/blog/startups-that-recently-raised-series-a-funding", openHomeLastmod, "daily", "0.7");
  add("/blog/how-to-negotiate-startup-job-offers", openHomeLastmod, "weekly", "0.6");
  add("/blog/where-to-find-remote-ai-jobs", openHomeLastmod, "daily", "0.7");
  add("/locations", openHomeLastmod, "daily", "0.8");
  if (plan) {
    // Hub URLs governed by the gradual-unlock plan: only unlocked, eligible ones.
    for (const loc of [...plan.indexable].sort()) add(loc, openHomeLastmod, "daily", loc === "/locations/remote" ? "0.8" : "0.7");
  } else {
    for (const metro of METROS) {
      const metroN = jobsInMetro(open, metro).length;
      if (!metroN) continue;
      add(`/locations/${metro.slug}`, openHomeLastmod, "daily", metro.slug === "remote" ? "0.8" : "0.7");
      for (const [dept, slug] of Object.entries(DEPT_SLUGS)) {
        const n = jobsInMetroDept(open, metro, dept).length;
        if (n >= COMBO_MIN_OPEN) add(`/locations/${metro.slug}/${slug}`, openHomeLastmod, "daily", "0.7");
      }
    }
  }
  for (const slug of Object.values(DEPT_SLUGS)) add(`/roles/${slug}`, openHomeLastmod, "daily", "0.7");
  add("/alerts", openHomeLastmod, "weekly", "0.6");
  const seenCo = new Set();
  for (const c of companies || []) {
    if (seenCo.has(c.slug)) continue;
    seenCo.add(c.slug);
    add(`/companies/${encodeURIComponent(c.slug)}`, ymd(c.lastmod) || openHomeLastmod, "daily", "0.7");
  }
  const cap = 8000;
  for (const j of (jobs || []).slice(0, cap)) {
    add(`/jobs/${encodeURIComponent(j.companySlug)}/${encodeURIComponent(j.slug)}`, ymd(j.lastSeen || j.lastmod), "weekly", j.status === "open" ? "0.6" : "0.3");
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

function xmlEsc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function urlset(rows) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.map(([loc, lm]) => `<url><loc>${xmlEsc(SITE + loc)}</loc>${lm ? `<lastmod>${lm}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`;
}
export const SITEMAP_JOBS_PER_FILE = 5000;
/**
 * Sitemap index + child sitemaps. Returns { index, files: { name: xml } }.
 * core = static pages + hubs (governed by the unlock plan); companies = employers
 * with open jobs; jobs-N = every open job page (closed jobs are noindex, left out).
 */
export function buildSitemaps(lastmod, companies, catalogJobs, landing, plan) {
  const files = {};
  files["sitemap-core.xml"] = buildSitemap(lastmod, [], landing, plan).replace(/<url><loc>[^<]*\/jobs\/[^<]*<\/loc>.*?<\/url>\n?/g, "");
  const ymd = (x) => String(x || "").slice(0, 10);
  const cos = (companies || []).filter((c) => (c.open || 0) > 0).map((c) => [`/companies/${encodeURIComponent(c.slug)}`, ymd(c.lastmod) || lastmod]);
  files["sitemap-companies.xml"] = urlset(cos);
  const seen = new Set();
  const jobs = [];
  for (const j of catalogJobs || []) {
    if (j.status !== "open" || !j.companySlug || !j.slug) continue;
    const loc = `/jobs/${encodeURIComponent(j.companySlug)}/${encodeURIComponent(j.slug)}`;
    if (seen.has(loc)) continue;
    seen.add(loc);
    jobs.push([loc, ymd(j.lastSeen) || lastmod]);
  }
  jobs.sort((a, b) => b[1].localeCompare(a[1]));
  for (let i = 0; i * SITEMAP_JOBS_PER_FILE < jobs.length; i++) {
    files[`sitemap-jobs-${i + 1}.xml`] = urlset(jobs.slice(i * SITEMAP_JOBS_PER_FILE, (i + 1) * SITEMAP_JOBS_PER_FILE));
  }
  const index = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.keys(files).map((n) => `<sitemap><loc>${SITE}/${n}</loc><lastmod>${lastmod}</lastmod></sitemap>`).join("\n")}\n</sitemapindex>\n`;
  return { index, files, counts: { companies: cos.length, jobs: jobs.length } };
}
