import { htmlEscape } from "./board.js";
import { layout, jobCard } from "./pages.js";
import { asOf, companyCard, openJobs, groupCompanies } from "./content.js";
import { METROS, countByMetro, jobsInMetro, findMetro } from "./filters.js";

export function renderLocationsHub(jobs, generatedAtEt) {
  const rows = countByMetro(jobs);
  const cards = rows.map((m) => `<a class="card" href="/locations/${m.slug}"><h3>${htmlEscape(m.name)}</h3><div class="meta">${m.count} open role${m.count===1?"":"s"} · ${m.companies} compan${m.companies===1?"y":"ies"}</div></a>`).join("");
  return layout({
    title: "Startup jobs by US city and remote — Startboard",
    description: "Official USA startup jobs grouped by metro area and remote-US work, using location text from the original postings.",
    path: "/locations",
    body: `<h1>Jobs by location</h1>
      <p class="lede">Each page lists official openings whose location or workplace text matches that metro (or remote). A posting can appear in more than one place if it names several sites. ${asOf(generatedAtEt)}</p>
      <div class="grid">${cards}</div>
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
    ? "Remote startup jobs in the USA — Startboard"
    : `Startup jobs in ${metro.name} — Startboard`;
  const description = isRemote
    ? "Remote and remote-US official startup jobs for candidates in the United States, from employer boards and attributed feeds."
    : `Official USA startup jobs in ${metro.name}, including roles that list this metro among several locations. Live list from Startboard's snapshot.`;
  const intro = isRemote
    ? `These roles are marked remote or have remote in the official location text, and they are already in our USA (or remote-US) set. Confirm work-authorization and time-zone limits on the official posting.`
    : `A role appears here when the official location text mentions ${htmlEscape(metro.name)} or a close alias (for example a nearby city we group with this metro). Postings that also say Remote can show up here and on the remote page.`;
  const body = `<h1>${isRemote ? "Remote startup jobs (USA)" : `Startup jobs in ${htmlEscape(metro.name)}`}</h1>
    <p class="lede">${intro} ${asOf(generatedAtEt)}</p>
    <p>${matches.length} open role${matches.length===1?"":"s"} at ${companies.length} compan${companies.length===1?"y":"ies"} in this snapshot.</p>
    <h2>Companies hiring here</h2>
    <div class="grid">${companies.slice(0, 60).map(companyCard).join("") || "<p>No companies matched in this snapshot.</p>"}</div>
    <h2>Open roles</h2>
    ${matches.length ? matches.slice(0, 100).map(jobCard).join("") + (matches.length > 100 ? `<p class="meta">Showing 100 of ${matches.length}.</p>` : "") : `<div class="notice">No open roles currently match ${htmlEscape(metro.name)}. Browse <a href="/locations">other cities</a> or <a href="/">all jobs</a>.</div>`}
    <p class="meta">See <a href="/locations">all locations</a> · <a href="/blog/best-cities-for-startup-jobs-in-america">city counts</a> · <a href="/locations/remote">remote US</a></p>`;
  return layout({
    title, description, path: `/locations/${metro.slug}`,
    robots: matches.length ? "index,follow" : "noindex,follow",
    body,
  });
}

export { METROS, findMetro };
