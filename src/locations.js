import { htmlEscape, DEPT_SLUGS } from "./board.js";
import { layout, jobCard, breadcrumbLd, crumbsHtml, cityRoleLinks } from "./pages.js";
import { asOf, companyCard, openJobs, groupCompanies } from "./content.js";
import { METROS, countByMetro, jobsInMetro, findMetro, jobsInMetroDept, COMBO_MIN_OPEN } from "./filters.js";
import { alertCta, hubFacts, metroNote, stateCounts, HUB_MIN_OPEN, metroLabel, fmtN } from "./hubs.js";

export function renderLocationsHub(jobs, generatedAtEt) {
  const rows = countByMetro(jobs);
  const cards = rows.map((m) => `<a class="card" href="/locations/${m.slug}"><h3>${htmlEscape(m.name)}</h3><div class="meta">${m.count} open role${m.count===1?"":"s"} · ${m.companies} compan${m.companies===1?"y":"ies"}</div></a>`).join("");
  const trail = [{name:"Home",path:"/"},{name:"Locations",path:"/locations"}];
  const open = openJobs(jobs);
  const totalOpen = open.length;
  const cityCount = rows.length;
  return layout({
    title: `Startup Jobs by US City and Remote: ${totalOpen} Open Roles | Startup Jobs USA`,
    description: `${totalOpen} official USA startup jobs grouped by ${cityCount} metro areas and remote-US work, using location text from the original postings.`,
    path: "/locations",
    jsonLd: breadcrumbLd(trail),
    body: `${crumbsHtml(trail)}<h1>Startup jobs by US city and remote</h1>
      <p class="lede">This directory lists ${totalOpen} open official USA startup job${totalOpen===1?"":"s"} across ${cityCount} location page${cityCount===1?"":"s"} (US cities and remote-US work). Each page lists official openings whose location or workplace text matches that metro (or remote). A posting can appear in more than one place if it names several sites. ${asOf(generatedAtEt)}</p>
      ${alertCta({ label: "USA startup" })}
      <h2>By metro area</h2>
      <div class="grid">${cards}</div>
      ${(() => { const st = stateCounts(jobs).filter((x) => x.count >= HUB_MIN_OPEN); return st.length ? `<h2>By state</h2><div class="grid">${st.map((x) => `<a class="card" href="/locations/${x.slug}"><h3>Startup jobs in ${htmlEscape(x.name)}</h3><div class="meta">${x.count} open role${x.count===1?"":"s"}</div></a>`).join("")}</div>` : ""; })()}
      <p class="meta">Also see <a href="/blog/best-cities-for-startup-jobs-in-america">city counts and methodology</a> and <a href="/locations/remote">remote US jobs</a>.</p>`,
  });
}

export function renderLocationPage(slug, jobs, generatedAtEt) {
  const metro = findMetro(slug);
  if (!metro) return null;
  const matches = jobsInMetro(jobs, metro);
  const companies = groupCompanies(matches);
  const isRemote = metro.slug === "remote";
  const title = isRemote
    ? `Remote Startup Jobs (USA): ${fmtN(matches.length)} Open Roles, Work From Anywhere in the US | Startup Jobs USA`
    : `Startup Jobs in ${metroLabel(metro)}: ${fmtN(matches.length)} Open Roles (Hiring Now) | Startup Jobs USA`;
  const description = isRemote
    ? `${fmtN(matches.length)} remote startup jobs open to US candidates at ${companies.length} startups: engineering, sales, marketing, product and more. Direct links to official postings, updated daily.`
    : `${fmtN(matches.length)} open startup jobs in ${metroLabel(metro)} at ${companies.length} startups: engineering, sales, marketing, product and more. Direct links to official company postings, updated daily.`;
  const intro = isRemote
    ? `These roles are marked remote or have remote in the official location text, and they are already in our USA (or remote-US) set. Confirm work-authorization and time-zone limits on the official posting.`
    : `A role appears here when the official location text mentions ${htmlEscape(metro.name)} or a close alias (for example a nearby city we group with this metro). Postings that also say Remote can show up here and on the remote page.`;
  const roleCards = cityRoleLinks(matches, metro);
  const roleBlock = roleCards.length
    ? `<h2>Browse by role in ${isRemote ? "remote US jobs" : htmlEscape(metro.name)}</h2><div class="grid">${roleCards.join("")}</div>`
    : "";
  const trail = [
    {name:"Home",path:"/"},
    {name:"Locations",path:"/locations"},
    {name: isRemote ? "Remote (US)" : metro.name, path: `/locations/${metro.slug}`},
  ];
  const body = `${crumbsHtml(trail)}
    <h1>${isRemote ? "Remote startup jobs (USA)" : `Startup jobs in ${htmlEscape(metroLabel(metro))}`}</h1>
    <p class="lede"><strong>${fmtN(matches.length)} open role${matches.length === 1 ? "" : "s"} at ${companies.length} startup${companies.length === 1 ? "" : "s"}${isRemote ? " hiring remotely in the US" : " hiring in " + htmlEscape(metroLabel(metro))}.</strong> ${intro} ${asOf(generatedAtEt)}</p>
    ${alertCta({ label: isRemote ? "remote US startup" : metro.name, loc: isRemote ? "" : metro.short || metro.name, remote: isRemote })}
    ${metroNote(metro.slug)}
    ${hubFacts(matches, { showDepts: true })}
    ${roleBlock}
    <h2>Companies hiring here</h2>
    <div class="grid">${companies.slice(0, 60).map(companyCard).join("") || "<p>No companies matched in this snapshot.</p>"}</div>
    <h2>Open roles</h2>
    ${matches.length ? matches.slice(0, 100).map(jobCard).join("") + (matches.length > 100 ? `<p class="meta">Showing 100 of ${matches.length}.</p>` : "") : `<div class="notice">No open roles currently match ${htmlEscape(metro.name)}. Browse <a href="/locations">other cities</a> or <a href="/">all jobs</a>.</div>`}
    <p class="meta">See <a href="/locations">all locations</a> · <a href="/blog/best-cities-for-startup-jobs-in-america">city counts</a> · <a href="/locations/remote">remote US</a></p>`;
  return layout({
    title, description, path: `/locations/${metro.slug}`,
    robots: matches.length ? "index,follow" : "noindex,follow",
    jsonLd: breadcrumbLd(trail),
    body,
  });
}

export function renderLocationRolePage(metroSlug, roleSlug, jobs, generatedAtEt) {
  const metro = findMetro(metroSlug);
  if (!metro) return null;
  const dept = Object.keys(DEPT_SLUGS).find((k) => DEPT_SLUGS[k] === roleSlug);
  if (!dept) return null;
  const matches = jobsInMetroDept(jobs, metro, dept);
  const companies = groupCompanies(matches);
  const isRemote = metro.slug === "remote";
  const title = isRemote
    ? `Remote Startup ${dept} Jobs (USA): ${fmtN(matches.length)} Open Roles | Startup Jobs USA`
    : `Startup ${dept} Jobs in ${metroLabel(metro)}: ${fmtN(matches.length)} Open Roles | Startup Jobs USA`;
  const description = isRemote
    ? `${fmtN(matches.length)} remote startup ${dept.toLowerCase()} jobs open to US candidates at ${companies.length} startups. Direct links to official postings, updated daily. Free email alerts.`
    : `${fmtN(matches.length)} open startup ${dept.toLowerCase()} jobs in ${metroLabel(metro)} at ${companies.length} startups. Direct links to official company postings, updated daily. Free email alerts.`;
  const heading = isRemote
    ? `Remote startup ${dept.toLowerCase()} jobs in the USA`
    : `Startup ${dept.toLowerCase()} jobs in ${metroLabel(metro)}`;
  const intro = isRemote
    ? `These ${dept.toLowerCase()} roles are marked remote or have remote in the official location text, and they are already in our USA (or remote-US) set. Confirm work-authorization and time-zone limits on the official posting.`
    : `A ${dept.toLowerCase()} role appears here when the official location text mentions ${htmlEscape(metro.name)} or a close alias. Postings that also say Remote can show up here and on the remote page.`;
  const trail = [
    {name:"Home",path:"/"},
    {name:"Locations",path:"/locations"},
    {name: isRemote ? "Remote (US)" : metro.name, path: `/locations/${metro.slug}`},
    {name: `${dept} jobs`, path: `/locations/${metro.slug}/${roleSlug}`},
  ];
  const thin = matches.length < COMBO_MIN_OPEN;
  const body = `${crumbsHtml(trail)}
    <h1>${htmlEscape(heading)}</h1>
    <p class="lede"><strong>${fmtN(matches.length)} open ${htmlEscape(dept.toLowerCase())} role${matches.length === 1 ? "" : "s"} at ${companies.length} startup${companies.length === 1 ? "" : "s"}.</strong> ${intro} ${asOf(generatedAtEt)}</p>
    ${alertCta({ label: isRemote ? `remote ${dept.toLowerCase()}` : `${metro.name} ${dept.toLowerCase()}`, dept, loc: isRemote ? "" : metro.short || metro.name, remote: isRemote })}
    ${hubFacts(matches)}
    <h2>Companies hiring</h2>
    <div class="grid">${companies.slice(0, 60).map(companyCard).join("") || "<p>No companies matched in this snapshot.</p>"}</div>
    <h2>Open ${htmlEscape(dept.toLowerCase())} roles</h2>
    ${matches.length ? matches.slice(0, 100).map(jobCard).join("") + (matches.length > 100 ? `<p class="meta">Showing 100 of ${matches.length}.</p>` : "") : `<div class="notice">No open ${htmlEscape(dept.toLowerCase())} roles currently match ${htmlEscape(metro.name)}. Browse <a href="/locations/${metro.slug}">${htmlEscape(metro.name)} jobs</a> or <a href="/roles/${roleSlug}">all ${htmlEscape(dept.toLowerCase())} jobs</a>.</div>`}
    <p class="meta">See <a href="/locations/${metro.slug}">all jobs in ${htmlEscape(isRemote ? "remote US" : metro.name)}</a> · <a href="/roles/${roleSlug}">all USA ${htmlEscape(dept.toLowerCase())} jobs</a> · <a href="/locations">all locations</a></p>`;
  return layout({
    title, description, path: `/locations/${metro.slug}/${roleSlug}`,
    robots: thin ? "noindex,follow" : "index,follow",
    jsonLd: breadcrumbLd(trail),
    body,
  });
}

export { METROS, findMetro };
