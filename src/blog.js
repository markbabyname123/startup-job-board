import { htmlEscape } from "./board.js";
import { layout, jobCard } from "./pages.js";
import {
  asOf, companyCard, openJobs, groupCompanies, hasAiSignal, isEngineeringRole,
  hasFintechSignal, isRemoteJob, jobsOverSalary, isSeriesA, normalizeStage,
  countByMetro, BLOG_POSTS, isSalesRole,
} from "./content.js";
import { jobsInMetro } from "./filters.js";
import { renderFundedHiringPage } from "./funded.js";

function moreLinks(links) {
  return `<p class="meta">Related: ${links.map((l) => `<a href="${l.href}">${htmlEscape(l.label)}</a>`).join(" · ")}</p>`;
}
function listOrNote(jobs, empty, cap = 60) {
  if (!jobs || !jobs.length) return `<div class="notice">${empty}</div>`;
  return jobs.slice(0, cap).map(jobCard).join("") + (jobs.length > cap ? `<p class="meta">Showing ${cap} of ${jobs.length}.</p>` : "");
}

export function renderBlogIndex(generatedAtEt) {
  const cards = BLOG_POSTS.map((p) => `<a class="card" href="/blog/${p.slug}"><h3>${htmlEscape(p.title)}</h3><div class="meta">Published ${htmlEscape(p.date)}</div></a>`).join("");
  return layout({
    title: "Startup jobs blog — Startup Jobs USA",
    description: "Original, USA-focused articles on startup jobs, pay (only when stated), cities, equity, and hiring companies, tied to live official listings.",
    path: "/blog",
    body: `<h1>Startup Jobs USA blog</h1>
      <p class="lede">Short, sourced explainers. When we cite a job count or a salary, it comes from official listings on this board, with an as-of date. We do not invent statistics. ${asOf(generatedAtEt)}</p>
      <div class="grid">${cards}</div>`,
  });
}

function article({ slug, title, description, generatedAtEt, intro, body }) {
  const meta = BLOG_POSTS.find((p) => p.slug === slug);
  return layout({
    title: `${title} | Startup Jobs USA`,
    description,
    path: `/blog/${slug}`,
    body: `<p class="meta"><a href="/blog">Blog</a> · ${htmlEscape((meta && meta.date) || "")} · ${asOf(generatedAtEt)}</p>
      <h1>${htmlEscape(title)}</h1>
      <p class="lede">${intro}</p>
      <div class="prose">${body}</div>`,
  });
}

export function renderBlogPost(slug, jobs, generatedAtEt, extra = {}) {
  const open = openJobs(jobs);
  const map = {
    "best-startups-to-work-for-in-america": () => bestStartups(open, generatedAtEt),
    "startup-jobs-that-pay-over-150k": () => pay150(open, generatedAtEt),
    "how-to-find-startup-jobs-before-everyone-else": () => findEarly(open, generatedAtEt),
    "working-at-a-startup-vs-a-big-corporation": () => vsCorp(generatedAtEt),
    "do-startup-employees-get-equity": () => getEquity(generatedAtEt),
    "best-cities-for-startup-jobs-in-america": () => cities(open, generatedAtEt),
    "highest-paying-startup-engineering-jobs": () => engPay(open, generatedAtEt),
    "best-fintech-startups-to-work-for": () => fintech(open, generatedAtEt),
    "startups-that-recently-raised-series-a-funding": () => renderFundedHiringPage(jobs, extra.funded || null, generatedAtEt),
    "how-to-negotiate-startup-job-offers": () => negotiate(generatedAtEt),
    "where-to-find-remote-ai-jobs": () => remoteAi(open, generatedAtEt),
  };
  const fn = map[slug];
  return fn ? fn() : null;
}

function bestStartups(open, generatedAtEt) {
  const companies = groupCompanies(open);
  const early = companies.filter((c) => c.stage);
  return article({
    slug: "best-startups-to-work-for-in-america",
    title: "Best Startups to Work for in America",
    description: "A transparent look at US startups that are hiring now, based on official job counts and source-stated stage, not a culture survey.",
    generatedAtEt,
    intro: `“Best” is a marketing word. We do not have glassdoor-style reviews, and we will not invent them. What we can show, honestly, is which US companies are hiring on Startup Jobs USA right now, how many official roles they have in this snapshot, and the stage a source stated, if any.`,
    body: `<p>This board lists ${open.length} open USA roles at ${companies.length} companies in the current snapshot. The companies below are ordered by the number of official open roles we currently carry, which is a hiring signal, not a rating of benefits, managers, or culture.</p>
      <p>If a stage appears, it was stated by a source already in our data (often a Hacker News Who is hiring comment). If no stage is shown, we do not have a sourced label.</p>
      <h2>Companies hiring now, by official open roles</h2>
      <div class="grid">${companies.slice(0, 40).map(companyCard).join("")}</div>
      <h2>Companies with a source-stated stage</h2>
      <p>${early.length} of those companies have a stated stage or batch label.</p>
      <div class="grid">${early.slice(0, 24).map(companyCard).join("")}</div>
      <p>For entry-level openings, see <a href="/guides/startup-jobs-with-no-experience">startup jobs with no experience</a>. For early-stage labels, see <a href="/funding/emerging-american-startups">emerging American startups</a>.</p>
      ${moreLinks([{href:"/companies",label:"Full company directory"},{href:"/locations",label:"Jobs by city"}])}`,
  });
}

function pay150(open, generatedAtEt) {
  const hits = jobsOverSalary(open, 150);
  const empty = `<div class="notice"><strong>No roles in this snapshot state an annual USD salary of $150k or more.</strong> Most official feeds do not publish pay. We do not estimate it from title, level, or location. Check the official posting, or browse <a href="/">all open jobs</a>, <a href="/roles/engineering">engineering</a>, and <a href="/industries/highest-paying-startup-sales-jobs">sales roles with any stated pay</a>.</div>`;
  return article({
    slug: "startup-jobs-that-pay-over-150k",
    title: "Startup Jobs That Pay Over $150K",
    description: "US startup jobs whose official source states an annual salary of $150,000 or more. If pay is not stated, the role is omitted.",
    generatedAtEt,
    intro: `This list includes a role only when the official source stated an annual USD salary or range whose top (or only) figure is at least $150,000. Hourly, monthly, and OTE-only figures are not converted into a year of pay.`,
    body: `${hits.length ? `<p>${hits.length} open role${hits.length===1?"":"s"} currently meet that rule.</p>${listOrNote(hits, empty, 80)}` : empty}
      <p>Pay can change, and some postings list a wide range. Always confirm the number on the official page. See also <a href="/blog/highest-paying-startup-engineering-jobs">engineering roles with stated pay</a> and <a href="/industries/highest-paying-startup-sales-jobs">sales roles with stated pay</a>.</p>`,
  });
}

function findEarly(open, generatedAtEt) {
  return article({
    slug: "how-to-find-startup-jobs-before-everyone-else",
    title: "How to Find Startup Jobs Before Everyone Else",
    description: "Practical ways to see official US startup openings early: company career pages, ATS feeds, and public hiring threads, without rumor or invented lists.",
    generatedAtEt,
    intro: `The earliest listings usually appear on a company’s own careers page or applicant-tracking system, not on a big job board. You do not need insider access to use those official pages.`,
    body: `<h2>Watch official career pages and ATS boards</h2>
      <p>Most of the companies on Startup Jobs USA publish jobs on Greenhouse, Ashby, Lever, or a similar public board. Those feeds are the same source we refresh throughout the day. Bookmark the careers page of companies you care about, and use this site’s <a href="/companies">company directory</a> and <a href="/">${open.length} current official openings</a> as a starting index, not as a replacement for the posting itself.</p>
      <h2>Use public hiring threads</h2>
      <p>Hacker News runs a monthly “Who is hiring?” thread. Comments sometimes include a company name, a stage or YC batch, and a link to an official board. We only keep a role after that board returns real USA jobs. You can also read the thread yourself and follow the original links.</p>
      <h2>Be early in the process, not early with a weak application</h2>
      <p>Applying in the first days can help at a small team, but a clear, specific application still matters more than speed alone. Have a short note that shows you understood the product. Keep a list of companies rather than refreshing a single keyword on a huge aggregator.</p>
      <h2>Filters that actually help</h2>
      <ul>
        <li><a href="/guides/startup-jobs-with-no-experience">Entry-level and new-grad titles</a></li>
        <li><a href="/locations/remote">Remote US roles</a></li>
        <li><a href="/funding/newly-funded-hiring">Companies with a source-stated early stage</a></li>
        <li><a href="/blog/where-to-find-remote-ai-jobs">Remote AI roles</a></li>
      </ul>
      <p>Avoid unofficial “stealth hiring” lists that never link to a real posting. If you cannot open the official role, treat the rumor as unverified.</p>
      ${moreLinks([{href:"/sources",label:"How Startup Jobs USA sources jobs"},{href:"/blog/how-to-negotiate-startup-job-offers",label:"Negotiating offers"}])}`,
  });
}

function vsCorp(generatedAtEt) {
  return article({
    slug: "working-at-a-startup-vs-a-big-corporation",
    title: "Working at a Startup vs. a Big Corporation",
    description: "A balanced, general comparison of startup and large-company work in the US: scope, risk, pay mix, process, and what to ask. Not a promise about any company.",
    generatedAtEt,
    intro: `Neither path is automatically better. The useful differences are about scope, risk, process, and how you are paid. They vary enormously by team. Nothing below is a claim about a named company.`,
    body: `<h2>Scope and speed</h2>
      <p>At a smaller company you may own a broader slice of the work, including tasks that would be split across teams at a large firm. That can be a fast way to learn, and it can also mean less backup, fuzzier role boundaries, and more context switching.</p>
      <h2>Process and resources</h2>
      <p>Large companies often have more established processes, internal tools, and specialist partners (legal, recruiting, design systems). Startups may move with fewer checks and fewer resources. That tradeoff can feel freeing or chaotic, depending on the team and on you.</p>
      <h2>Pay mix and risk</h2>
      <p>Large firms may pay more cash and offer more predictable benefits. Startups may lean on equity, whose value is uncertain. Job security is not guaranteed in either place. A startup can run out of money; a corporation can reorg. Ask about runway only if the company is willing to discuss it, and do not treat informal answers as audited facts.</p>
      <h2>What to look at besides the logo</h2>
      <ul>
        <li>The actual team size and who you would work with day to day.</li>
        <li>How performance and promotions are decided, if they can explain it clearly.</li>
        <li>The official job posting, not a recruiter’s paraphrase. Start with <a href="/">current official roles</a>.</li>
        <li>Equity documents, if equity matters to you. See <a href="/guides/startup-equity-and-stock-options">how startup equity works</a>.</li>
      </ul>
      ${moreLinks([{href:"/blog/do-startup-employees-get-equity",label:"Do employees get equity?"},{href:"/companies",label:"Companies hiring"}])}`,
  });
}

function getEquity(generatedAtEt) {
  return article({
    slug: "do-startup-employees-get-equity",
    title: "Do Startup Employees Get Equity?",
    description: "Many US startups grant options or RSUs, but it is not automatic. What equity is, when it appears, and which questions to ask, without invented percentages.",
    generatedAtEt,
    intro: `Often yes, not always. Equity is a common part of US startup offers, especially for full-time employees, but it is a company-by-company decision. We do not have a comprehensive dataset of who grants what, so we will not invent a percentage of startups that “always” offer stock.`,
    body: `<p>When equity is part of an offer, it usually arrives as stock options or RSUs under a written equity plan. Contractors and intern arrangements vary even more, and some roles are cash-only.</p>
      <p>Equity is not a bonus check. Options may require you to pay a strike price later. Shares may be hard to sell while the company is private. Vesting and cliffs decide when you actually earn the grant. For the mechanics, read our guide to <a href="/guides/startup-equity-and-stock-options">options, RSUs, vesting, 409A, and ISO vs NSO</a>.</p>
      <h2>Questions worth asking</h2>
      <ul>
        <li>Is equity part of this offer, and what type of award is it?</li>
        <li>How many shares or units, what is the vesting schedule, and is there a cliff?</li>
        <li>For options, what is the strike price and the post-termination exercise window?</li>
        <li>Where can I read the plan and the grant agreement before I sign?</li>
      </ul>
      <p>If a posting on this board does not mention equity, that silence is not evidence either way. Check the official offer. This is general information, not legal, tax, or investment advice.</p>
      ${moreLinks([{href:"/blog/how-to-negotiate-startup-job-offers",label:"Negotiating offers"},{href:"/guides/startup-jobs-with-no-experience",label:"Entry-level jobs"}])}`,
  });
}

function cities(open, generatedAtEt) {
  const rows = countByMetro(open).filter((m) => m.slug !== "remote" && m.count > 0);
  const remote = countByMetro(open).find((m) => m.slug === "remote");
  const table = `<table><thead><tr><th>Metro</th><th>Open roles in our snapshot</th><th>Companies</th></tr></thead><tbody>${
    rows.map((m) => `<tr><td><a href="/locations/${m.slug}">${htmlEscape(m.name)}</a></td><td>${m.count}</td><td>${m.companies}</td></tr>`).join("")
  }</tbody></table>`;
  return article({
    slug: "best-cities-for-startup-jobs-in-america",
    title: "Best Cities for Startup Jobs in America",
    description: "US metros ranked by official startup job counts on Startup Jobs USA, plus remote-US roles. Counts are from our live snapshot, not a quality-of-life survey.",
    generatedAtEt,
    intro: `The ranking below is not a “best places to live” list. It is a count of official USA startup roles on Startup Jobs USA whose location text matches a metro, plus a separate remote-US count. A job can appear in more than one city if the posting lists several sites.`,
    body: `${remote ? `<p><a href="/locations/remote">Remote US roles</a> in this snapshot: ${remote.count} openings at ${remote.companies} companies.</p>` : ""}
      ${table}
      <p>Location strings are messy (“New York, NY, or Remote”). We match conservative aliases and leave unmatched text out of a city row rather than guess. See the <a href="/locations">locations hub</a> for live lists in each metro.</p>`,
  });
}

function engPay(open, generatedAtEt) {
  const hits = jobsOverSalary(open.filter(isEngineeringRole), 0);
  const over = hits.filter((j) => (j.salMax || j.salMin) >= 150);
  const empty = `<div class="notice"><strong>No engineering roles in this snapshot include a stated annual salary.</strong> We will not estimate pay from titles like “senior” or from city. Browse <a href="/roles/engineering">all engineering jobs</a> and confirm compensation on the official posting.</div>`;
  return article({
    slug: "highest-paying-startup-engineering-jobs",
    title: "Highest-Paying Startup Engineering Jobs",
    description: "US startup engineering jobs ranked only when the official source stated an annual salary. Unstated pay is omitted, not estimated.",
    generatedAtEt,
    intro: `Engineering titles are ranked here only when the source stated an annual USD salary or range. The sort uses the top of that stated range.`,
    body: `${hits.length ? `<p>${hits.length} engineering role${hits.length===1?"":"s"} have a stated annual salary. ${over.length} of those state a top figure at or above $150k.</p>${listOrNote(hits, empty, 80)}` : empty}
      ${moreLinks([{href:"/blog/startup-jobs-that-pay-over-150k",label:"All departments, $150k+ stated"},{href:"/roles/engineering",label:"All engineering jobs"}])}`,
  });
}

function fintech(open, generatedAtEt) {
  const matches = open.filter(hasFintechSignal);
  const companies = groupCompanies(matches);
  return article({
    slug: "best-fintech-startups-to-work-for",
    title: "Best Fintech Startups to Work For",
    description: "US fintech and payments companies currently hiring on Startup Jobs USA, based on official jobs and finance signals in the data, not a culture ranking.",
    generatedAtEt,
    intro: `We are not grading “best places to work.” The companies below are hiring in the current snapshot and either have a known payments or banking board already in our official feeds, or have a finance signal in the official title or snippet.`,
    body: `<p>${companies.length} compan${companies.length===1?"y":"ies"} · ${matches.length} open role${matches.length===1?"":"s"}.</p>
      <div class="grid">${companies.slice(0, 40).map(companyCard).join("") || "<p>No fintech matches in this snapshot.</p>"}</div>
      <h2>Open roles</h2>
      ${listOrNote(matches, "No fintech matches right now.", 50)}
      <p>Remote-only view: <a href="/industries/remote-fintech-startup-jobs">remote fintech startup jobs</a>.</p>`,
  });
}

function seriesA(open, generatedAtEt) {
  const companies = groupCompanies(open).filter((c) => isSeriesA(c.stage));
  return article({
    slug: "startups-that-recently-raised-series-a-funding",
    title: "Startups That Recently Raised Series A Funding",
    description: "Startups that recently raised Series A funding and are hiring in the US, listed only when a source already in our data states a Series A stage. No invented raise amounts or close dates.",
    generatedAtEt,
    intro: `This page lists startups that recently raised Series A funding, limited to US companies that are hiring in the current Startup Jobs USA snapshot and whose source already states a Series A stage. We do not have a reliable close date or amount for these companies, so we do not call a round “this week” or “this month,” and we do not attach a dollar figure.`,
    body: `<p>${companies.length} hiring compan${companies.length===1?"y has":"ies have"} a Series A label in the current snapshot. The usual source is a stage note on a hiring post (for example Hacker News). ${asOf(generatedAtEt)}</p>
      <div class="grid">${companies.slice(0, 60).map(companyCard).join("") || "<p>No Series A labels are present in this snapshot. When a hiring source states Series A, those companies will appear here.</p>"}</div>
      <p>For early-stage hiring more broadly (pre-seed, seed, Series A, YC), see <a href="/funding/newly-funded-hiring">newly funded companies hiring</a>. For why we do not publish a “raised this month” list, see <a href="/funding/raised-this-month">that explanation</a>.</p>`,
  });
}

function negotiate(generatedAtEt) {
  return article({
    slug: "how-to-negotiate-startup-job-offers",
    title: "How to Negotiate Startup Job Offers",
    description: "General, practical guidance for negotiating a US startup offer: cash, equity, title, and time, without invented salary numbers.",
    generatedAtEt,
    intro: `Negotiation is normal. It is also a place where people invent salary benchmarks. We will not quote a “typical” number we cannot source. The useful work is understanding the official offer and asking clear questions.`,
    body: `<h2>Read the whole offer</h2>
      <p>Cash, bonus, equity, benefits, start date, and any relocation or remote policy should be in writing. For equity, ask for the grant type, share count, vesting, cliff, strike, and exercise window. Our <a href="/guides/startup-equity-and-stock-options">equity guide</a> lists those terms.</p>
      <h2>Decide what you are optimizing</h2>
      <p>Some people need a higher base. Some people care more about scope, title, or a longer exercise window. Asking for everything at once without a reason is harder than asking for one or two concrete changes.</p>
      <h2>Use only numbers you can stand behind</h2>
      <p>If another official written offer is part of your reasoning, say so honestly. Do not invent a competing offer. If a Startup Jobs USA listing states a salary range, that range came from the source and can be a reference point; most listings still do not state pay. See <a href="/blog/startup-jobs-that-pay-over-150k">roles with stated pay of $150k or more</a> when that data exists.</p>
      <h2>Stay professional and get it in writing</h2>
      <p>A short, polite note that restates the offer, names the change you are asking for, and thanks the recruiter is enough. When they agree, wait for the revised written offer before you resign from another job. This is general information, not legal or financial advice.</p>
      ${moreLinks([{href:"/blog/working-at-a-startup-vs-a-big-corporation",label:"Startup vs. corporation"},{href:"/guides/startup-jobs-with-no-experience",label:"Entry-level jobs"}])}`,
  });
}

function remoteAi(open, generatedAtEt) {
  const matches = open.filter((j) => hasAiSignal(j) && isRemoteJob(j));
  const companies = groupCompanies(matches);
  const eng = matches.filter(isEngineeringRole);
  return article({
    slug: "where-to-find-remote-ai-jobs",
    title: "Where to Find Remote AI Jobs",
    description: "Remote US AI and machine-learning jobs from official startup listings, plus how we define an AI signal in the data.",
    generatedAtEt,
    intro: `Remote AI work shows up first on official careers pages and public ATS boards. The list below is every current Startup Jobs USA opening that is remote-friendly and that carries an AI or machine-learning signal in the company, title, or official snippet.`,
    body: `<p>${matches.length} remote role${matches.length===1?"":"s"} at ${companies.length} compan${companies.length===1?"y":"ies"} (including ${eng.length} engineering or data titles).</p>
      <h2>Companies</h2>
      <div class="grid">${companies.slice(0, 40).map(companyCard).join("") || "<p>No remote AI matches in this snapshot.</p>"}</div>
      <h2>Open remote AI roles</h2>
      ${listOrNote(matches, "No remote AI matches in this snapshot. Try all AI engineering roles or all remote jobs.", 60)}
      <p>See also <a href="/industries/ai-startups-hiring-engineers">AI startups hiring engineers</a> (onsite included) and <a href="/locations/remote">all remote US jobs</a>.</p>`,
  });
}
