import { SITE, htmlEscape, slugify, companySlug, DEPT_SLUGS, allowsJobPostingSchema, careersUrl, formatEt } from "./board.js";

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
`;

export function layout({ title, description, path, robots, jsonLd, body, canonical }) {
  const can = canonical || SITE + path;
  const robotsTag = robots ? `<meta name="robots" content="${htmlEscape(robots)}" />` : `<meta name="robots" content="index,follow" />`;
  const ld = jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : "";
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
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>${CSS}</style>
${ld}
</head>
<body>
<header><div class="wrap row">
  <a class="brand" href="/">Start<em>board</em></a>
  <nav>
    <a href="/">Open jobs</a>
    <a href="/companies">Companies</a>
    <a href="/roles">Roles</a>
    <a href="/sources">Sources</a>
  </nav>
</div></header>
<main class="wrap">${body}</main>
<footer><div class="wrap">USA-only startup jobs from official employer boards and public feeds that allow reuse with attribution. Closed roles are kept as an archive and are clearly marked. <a href="/sources">Sources and terms</a>.</div></footer>
</body></html>`;
}

function jobHref(j) {
  return `/jobs/${encodeURIComponent(j.companySlug || companySlug(j.company))}/${encodeURIComponent(j.slug)}`;
}

export function jobCard(j) {
  const st = j.status === "closed" ? `<span class="pill closed">Closed</span>` : `<span class="pill open">Open</span>`;
  const src = j.source ? `<span class="pill">${htmlEscape(j.source)}</span>` : "";
  const when = j.status === "closed"
    ? `Last seen ${htmlEscape((j.lastSeen || "").slice(0, 10))}`
    : (j.publishedAt ? `Posted ${htmlEscape(String(j.publishedAt).slice(0, 10))}` : "");
  return `<article class="card">
    <h3><a href="${jobHref(j)}">${htmlEscape(j.title)}</a></h3>
    <div class="meta">${htmlEscape(j.company)} · ${htmlEscape(j.location || "")} · ${htmlEscape(j.workplace || "")} ${st} ${src}</div>
    <div class="meta">${htmlEscape(when)}</div>
  </article>`;
}

export function renderCompaniesIndex(groups, generatedAtEt) {
  const cards = groups.map((g) => {
    const open = g.open || 0, closed = g.closed || 0;
    return `<a class="card" href="/companies/${encodeURIComponent(g.slug)}"><h3>${htmlEscape(g.company)}</h3><div class="meta">${open} open · ${closed} archived</div></a>`;
  }).join("");
  const thin = groups.length === 0;
  return layout({
    title: "Companies hiring — Startboard",
    description: "USA startup employers and archived roles on Startboard, from official hiring boards and attributed public feeds.",
    path: "/companies",
    robots: thin ? "noindex,follow" : "index,follow",
    body: `<h1>Companies</h1><p class="lede">Open and archived USA roles. Snapshot ${htmlEscape(generatedAtEt || "")}.</p><div class="grid">${cards || "<p>No companies in the archive yet.</p>"}</div>`,
  });
}

export function renderCompanyPage(company, jobs, generatedAtEt) {
  const open = jobs.filter((j) => j.status === "open");
  const closed = jobs.filter((j) => j.status !== "open");
  const careers = careersUrl(company, jobs);
  const thin = jobs.length === 0;
  const body = `<h1>${htmlEscape(company)}</h1>
    <p class="lede">${open.length} open USA role${open.length===1?"":"s"} · ${closed.length} archived. <a href="${htmlEscape(careers)}">Company careers / source</a>. Snapshot ${htmlEscape(generatedAtEt || "")}.</p>
    <h2>Open roles</h2>${open.length ? open.map(jobCard).join("") : "<p>No open roles in the current snapshot.</p>"}
    <h2>Archived / closed roles</h2>${closed.length ? closed.map(jobCard).join("") : "<p>No archived roles yet for this company.</p>"}`;
  return layout({
    title: `${company} jobs (USA) — Startboard`,
    description: `Official and attributed USA roles at ${company}, including closed postings kept for the record.`,
    path: `/companies/${companySlug(company)}`,
    robots: thin ? "noindex,follow" : "index,follow",
    body,
  });
}

export function renderRolesIndex(counts, generatedAtEt) {
  const cards = Object.entries(DEPT_SLUGS).map(([name, slug]) => {
    const c = counts[name] || { open: 0, closed: 0 };
    return `<a class="card" href="/roles/${slug}"><h3>${htmlEscape(name)}</h3><div class="meta">${c.open} open · ${c.closed} archived</div></a>`;
  }).join("");
  return layout({
    title: "Jobs by role — Startboard",
    description: "Browse USA startup jobs by department, including archived closed postings.",
    path: "/roles",
    body: `<h1>Jobs by role</h1><p class="lede">Snapshot ${htmlEscape(generatedAtEt || "")}.</p><div class="grid">${cards}</div>`,
  });
}

export function renderRolePage(dept, jobs, generatedAtEt) {
  const slug = DEPT_SLUGS[dept] || slugify(dept);
  const open = jobs.filter((j) => j.status === "open");
  const closed = jobs.filter((j) => j.status !== "open");
  const thin = jobs.length === 0;
  return layout({
    title: `${dept} jobs (USA) — Startboard`,
    description: `USA startup ${dept.toLowerCase()} roles, including closed postings kept in the archive.`,
    path: `/roles/${slug}`,
    robots: thin ? "noindex,follow" : "index,follow",
    body: `<h1>${htmlEscape(dept)} jobs</h1>
      <p class="lede">${open.length} open · ${closed.length} archived. Snapshot ${htmlEscape(generatedAtEt || "")}.</p>
      <h2>Open</h2>${open.length ? open.slice(0, 200).map(jobCard).join("") : "<p>No open roles in this category right now.</p>"}
      <h2>Archived / closed</h2>${closed.length ? closed.slice(0, 200).map(jobCard).join("") : "<p>No archived roles in this category yet.</p>"}`,
  });
}

export function renderJobPage(job, allForCompany) {
  const closed = job.status === "closed";
  const title = closed
    ? `${job.title} at ${job.company} (closed) — Startboard`
    : `${job.title} at ${job.company} — Startboard`;
  const description = closed
    ? `This ${job.company} role is closed. It was last seen in ${job.source} on ${(job.lastSeen || "").slice(0, 10)}. Official data only.`
    : `${job.title} at ${job.company} (${job.location}). Source: ${job.source}. Apply on the official posting.`;
  const careers = careersUrl(job.company, allForCompany || [job]);
  const first = (job.firstSeen || "").slice(0, 10);
  const last = (job.lastSeen || "").slice(0, 10);
  const closedLine = closed
    ? `<div class="notice"><strong>This role is closed.</strong> It is no longer in the official live feed. First seen ${htmlEscape(first) || "—"}; last seen in ${htmlEscape(job.source)} on ${htmlEscape(last) || "—"}.${job.closedAt ? ` Marked closed on ${htmlEscape(String(job.closedAt).slice(0,10))}.` : ""} Do not apply here — check the company's careers page for current openings.</div>
       <a class="btn ghost" href="${htmlEscape(careers)}" rel="noopener">View company careers / source</a>`
    : `<p>${htmlEscape(job.desc || "")}</p>
       <a class="btn" href="${htmlEscape(job.applyUrl || job.sourceUrl)}" rel="${job.sourceKind === "aggregator" ? "noopener" : "noopener"}">${job.source === "Remote OK" ? "View official posting on Remote OK" : "Apply on the official posting"}</a>
       <p class="meta" style="margin-top:10px">Source: ${htmlEscape(job.source)}. This board does not host applications.</p>
       ${job.source === "Jobicy" ? '<p class="meta">Jobs powered by Jobicy</p>' : ""}`;

  let jsonLd = null;
  if (!closed && allowsJobPostingSchema(job.sourceKind) && job.applyUrl) {
    const loc = {
      "@type": "Place",
      address: { "@type": "PostalAddress", addressCountry: "US", addressLocality: job.location || "United States" },
    };
    jsonLd = {
      "@context": "https://schema.org",
      "@type": "JobPosting",
      title: job.title,
      description: job.desc || job.title,
      datePosted: (job.publishedAt || job.firstSeen || "").slice(0, 10) || undefined,
      employmentType: "FULL_TIME",
      hiringOrganization: { "@type": "Organization", name: job.company },
      jobLocation: loc,
      url: SITE + `/jobs/${job.companySlug}/${job.slug}`,
      directApply: false,
    };
    if (job.workplace === "Remote") {
      jsonLd.jobLocationType = "TELECOMMUTE";
      jsonLd.applicantLocationRequirements = { "@type": "Country", name: "United States" };
    }
  }

  const body = `<p class="meta"><a href="/companies/${encodeURIComponent(job.companySlug)}">${htmlEscape(job.company)}</a> · ${htmlEscape(job.location || "")} · ${htmlEscape(job.dept || "")}
    ${closed ? '<span class="pill closed">Closed</span>' : '<span class="pill open">Open</span>'}
    <span class="pill">${htmlEscape(job.source)}</span>
    ${job.stage ? `<span class="pill">${htmlEscape(job.stage)}</span>` : ""}</p>
    <h1>${htmlEscape(job.title)}</h1>
    ${closedLine}
    <p class="meta">First seen ${htmlEscape(first) || "—"}${last ? ` · Last seen ${htmlEscape(last)}` : ""}</p>`;

  return layout({
    title, description,
    path: `/jobs/${job.companySlug}/${job.slug}`,
    jsonLd, body,
  });
}

export function renderSourcesPage() {
  const body = `<h1>Sources and terms</h1>
    <p class="lede">Startboard only uses official public employer APIs and public feeds whose terms allow reuse with attribution. Every listing links back to the original posting and names its source. USA-only (remote-US counts). No invented roles or salaries.</p>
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
    <p>LinkedIn, Wellfound, Indeed, Glassdoor, and Crunchbase are not scraped or reused. Arbeitnow is not used (terms appear to restrict public display, and the board is Germany-focused). The YC directory website and api.ycombinator.com are not fetched (the API’s robots.txt disallows all user-agents). Product Hunt is not used (official API requires a key). SEC Form D filings are public but are not a useful careers-page source here.</p>`;
  return layout({
    title: "Sources and terms — Startboard",
    description: "Official public APIs and feeds used by Startboard, with attribution rules and sources that are not used.",
    path: "/sources",
    body,
  });
}

export function buildSitemap(openHomeLastmod, companies, jobs) {
  const urls = [];
  const add = (loc, lastmod, changefreq, priority) => {
    urls.push(`  <url><loc>${SITE}${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}<changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`);
  };
  const ymd = (s) => (s ? String(s).slice(0, 10) : openHomeLastmod);
  add("/", openHomeLastmod, "hourly", "1.0");
  add("/companies", openHomeLastmod, "daily", "0.8");
  add("/roles", openHomeLastmod, "daily", "0.8");
  add("/sources", openHomeLastmod, "weekly", "0.4");
  for (const slug of Object.values(DEPT_SLUGS)) add(`/roles/${slug}`, openHomeLastmod, "daily", "0.6");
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
