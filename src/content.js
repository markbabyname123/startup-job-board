import { htmlEscape } from "./board.js";
import { layout, jobCard } from "./pages.js";
import {
  openJobs, groupCompanies, isEntryLevelJob, isInternshipJob, hasAiSignal, isEngineeringRole,
  hasFintechSignal, isSalesRole, isPmRole, isRemoteJob, hasStatedSalary,
  jobsOverSalary, normalizeStage, isYcBacked, isEarlyStage, isSeriesA,
  statedBacker, METROS, countByMetro, jobsInMetro, findMetro, similarJobs,
  GUIDE_PAGES, INDUSTRY_PAGES, FUNDING_PAGES, BLOG_POSTS,
} from "./filters.js";

export function asOf(generatedAtEt) {
  return generatedAtEt ? `Figures are from the official Startup Jobs USA snapshot as of ${htmlEscape(generatedAtEt)} (America/New_York).` : "";
}

export function companyCard(c) {
  const stage = c.stage ? ` · Stage as stated: ${htmlEscape(normalizeStage(c.stage) || c.stage)}` : "";
  return `<a class="card" href="/companies/${encodeURIComponent(c.slug)}"><h3>${htmlEscape(c.company)}</h3><div class="meta">${c.open} open USA role${c.open===1?"":"s"}${stage}</div></a>`;
}

function listOrNote(jobs, empty, cap = 80) {
  if (!jobs || !jobs.length) return `<div class="notice">${empty}</div>`;
  return jobs.slice(0, cap).map(jobCard).join("") + (jobs.length > cap ? `<p class="meta">Showing ${cap} of ${jobs.length} matching open roles.</p>` : "");
}

function moreLinks(links) {
  return `<p class="meta">Related: ${links.map((l) => `<a href="${l.href}">${htmlEscape(l.label)}</a>`).join(" · ")}</p>`;
}

export function renderGuidesIndex(generatedAtEt) {
  const cards = [
    ...GUIDE_PAGES,
    { path: "/industries", title: "Industry-specific jobs" },
    { path: "/funding", title: "Startup funding and company profiles" },
    { path: "/locations", title: "Jobs by US city and remote" },
  ].map((p) => `<a class="card" href="${p.path}"><h3>${htmlEscape(p.title)}</h3></a>`).join("");
  return layout({
    title: "Startup job guides — Startup Jobs USA",
    description: "Plain-English guides to entry-level startup jobs, equity and stock options, and how to use this USA job board.",
    path: "/guides",
    body: `<h1>Startup job guides</h1>
      <p class="lede">Practical explainers for people looking at US startup roles. ${asOf(generatedAtEt)}</p>
      <div class="grid">${cards}</div>
      ${moreLinks([{href:"/blog",label:"Blog"},{href:"/sources",label:"Sources"}])}`,
  });
}

export function renderEntryLevelPage(jobs, generatedAtEt) {
  const matches = openJobs(jobs).filter(isEntryLevelJob);
  const companies = groupCompanies(matches);
  const empty = matches.length
    ? ""
    : `<div class="notice"><strong>Few or no entry-level matches in this snapshot.</strong> We only list a role here when the title or official level points to intern, new-grad, junior, associate, apprenticeship, campus, or similar wording. That filter is strict on purpose, so mid-level jobs are not sold as “no experience.” Browse <a href="/">all open jobs</a> or <a href="/roles">jobs by role</a> instead.</div>`;
  const body = `<h1>Startup jobs with no experience</h1>
    <p class="lede">USA intern, new-grad, junior, and other officially labeled entry-level roles on Startup Jobs USA. ${asOf(generatedAtEt)}</p>
    <p>${matches.length} open role${matches.length===1?"":"s"} at ${companies.length} compan${companies.length===1?"y":"ies"} currently match those title or level keywords.</p>
    <p>A posting can still ask for some coursework, a portfolio, or a prior internship. We do not invent “no experience required” claims. Read the official listing before you apply.</p>
    ${empty}
    <h2>Open entry-level and junior roles</h2>
    ${listOrNote(matches, "No intern, new-grad, or junior titles are in the current snapshot.")}
    <h2>Companies hiring at this level</h2>
    <div class="grid">${companies.slice(0, 48).map(companyCard).join("") || "<p>None in this snapshot.</p>"}</div>
    ${moreLinks([{href:"/guides/startup-equity-and-stock-options",label:"How equity works"},{href:"/blog/how-to-find-startup-jobs-before-everyone-else",label:"How to find jobs early"},{href:"/roles",label:"Browse by role"}])}`;
  return layout({
    title: "Startup jobs with no experience (USA) — Startup Jobs USA",
    description: "Intern, new-grad, junior, and entry-level USA startup jobs, filtered from official postings by title and level keywords.",
    path: "/guides/startup-jobs-with-no-experience",
    robots: matches.length ? "index,follow" : "noindex,follow",
    body,
  });
}

export function renderInternshipsPage(jobs, generatedAtEt) {
  const matches = openJobs(jobs).filter(isInternshipJob);
  const companies = groupCompanies(matches);
  const remote = matches.filter(isRemoteJob);
  const empty = matches.length
    ? ""
    : `<div class="notice"><strong>No internships in this snapshot.</strong> We only list a role here when the official title or level includes intern, internship, or co-op. Browse <a href="/guides/startup-jobs-with-no-experience">entry-level and junior roles</a> or <a href="/">all open jobs</a> instead.</div>`;
  const body = `<h1>Startup internships in the USA</h1>
    <p class="lede">Official intern, internship, and co-op roles at US startups, including remote-US internships. ${asOf(generatedAtEt)}</p>
    <p>${matches.length} open internship${matches.length===1?"":"s"} at ${companies.length} compan${companies.length===1?"y":"ies"} in this snapshot${remote.length ? `, including ${remote.length} remote-friendly` : ""}.</p>
    <p>These are current postings whose official title or level uses intern, internship, or co-op wording. Read the company listing for eligibility, term dates, and whether the role is paid. We do not invent those details.</p>
    ${empty}
    <h2>Open internships</h2>
    ${listOrNote(matches, "No intern or co-op titles are in the current snapshot.")}
    <h2>Companies hiring interns</h2>
    <div class="grid">${companies.slice(0, 48).map(companyCard).join("") || "<p>None in this snapshot.</p>"}</div>
    ${moreLinks([{href:"/guides/startup-jobs-with-no-experience",label:"Entry-level and junior jobs"},{href:"/locations/remote",label:"Remote US jobs"},{href:"/roles",label:"Browse by role"}])}`;
  return layout({
    title: "Startup internships in the USA — Startup Jobs USA",
    description: "Official intern, internship, and co-op roles at US startups, including remote-US internships, from employer boards and attributed feeds.",
    path: "/guides/startup-internships",
    robots: matches.length ? "index,follow" : "noindex,follow",
    body,
  });
}

export function renderEquityGuide(generatedAtEt) {
  const body = `<h1>How startup equity and stock options work</h1>
    <p class="lede">A plain-English overview of options, RSUs, vesting, cliffs, 409A, and what to ask. General information, not financial, tax, or legal advice. ${asOf(generatedAtEt)}</p>
    <div class="prose">
      <p>Many US startups pay a mix of cash and equity. Equity is a chance to own a small piece of the company if it grows in value. It is not a guaranteed bonus, and it can end up worth a lot, a little, or nothing. The details live in your offer letter, equity plan, and (for options) an option grant notice.</p>
      <h2>Options vs. RSUs</h2>
      <p>A <strong>stock option</strong> is a right to buy shares later at a fixed <strong>strike price</strong> (also called an exercise price). You only benefit if the share value later is higher than that strike, and only after you actually exercise (buy) the shares, which takes cash and can create tax events.</p>
      <p><strong>RSUs</strong> (restricted stock units) are a promise to give you shares (or their cash equivalent) as they vest. You usually do not pay a strike price. RSUs are more common at later-stage companies. Options are more common at earlier-stage startups. Some companies use both, or use restricted stock rather than options.</p>
      <h2>Vesting and the cliff</h2>
      <p><strong>Vesting</strong> is the schedule on which you earn the grant. A very common US pattern is four years with a one-year <strong>cliff</strong>: nothing vests in the first year, then a block vests at the one-year mark, and the rest vests monthly or quarterly over the remaining three years. That pattern is common, not universal. Your grant documents control.</p>
      <p>If you leave before the cliff, you typically keep none of that grant. After the cliff, you usually keep what has already vested, subject to the plan (and, for options, a deadline to exercise after you leave).</p>
      <h2>Strike price and 409A</h2>
      <p>For options, the strike is often set at the <strong>fair market value</strong> of common stock on the grant date. Private companies in the US commonly get an independent valuation under <strong>Internal Revenue Code section 409A</strong> to support that price. A 409A valuation is not the same thing as a preferred-stock price from a funding round, and it is not a promise of what you could sell the shares for. You can ask when the last 409A was done and what strike applies to your grant.</p>
      <h2>ISO vs. NSO</h2>
      <p>US employees may see <strong>ISOs</strong> (incentive stock options) or <strong>NSOs</strong> (non-qualified stock options). The tax treatment differs, including alternative minimum tax issues for ISOs and ordinary-income treatment for many NSO exercises. The right label and tax result depend on the grant and on tax law. A tax professional should review your numbers before you exercise or sell.</p>
      <h2>Exercise, taxes, and post-termination windows</h2>
      <p>Exercising options means paying the strike times the number of shares, plus any taxes that are due. Some companies offer early exercise, early-exercise 83(b) elections, or longer post-termination exercise windows; many still use a 90-day window after you leave. None of those features should be assumed. Ask for the exercise window in writing.</p>
      <h2>Dilution and what “percent of the company” means</h2>
      <p>Your percentage ownership can shrink when the company issues new shares, including in a funding round. Offers sometimes quote a percentage, a number of shares, or an “option value” at a 409A or preferred price. Those are different math problems. A share count plus fully diluted shares outstanding is clearer than a round marketing number. Preferred stock also often has rights that common stock does not.</p>
      <h2>What to ask</h2>
      <ul>
        <li>Number of shares (or units), type of award (ISO, NSO, RSU, restricted stock), and vesting schedule, including the cliff.</li>
        <li>Strike price, grant date, and date of the latest 409A valuation (for options).</li>
        <li>Fully diluted shares outstanding, or another clear way to understand dilution.</li>
        <li>What happens if you leave, the company is acquired, or you are terminated: vesting, acceleration, and the exercise window.</li>
        <li>Any repurchase rights, transfer limits, or information-rights limits on employee shares.</li>
      </ul>
      <p>This page is educational. It is not tax, legal, or investment advice, and it is not an offer of securities. Equity terms vary by company and by state. Read the official plan documents and talk to a qualified advisor about your situation.</p>
    </div>
    ${moreLinks([{href:"/blog/do-startup-employees-get-equity",label:"Do employees get equity?"},{href:"/blog/how-to-negotiate-startup-job-offers",label:"Negotiating offers"},{href:"/guides/startup-jobs-with-no-experience",label:"Entry-level jobs"}])}`;
  return layout({
    title: "How startup equity and stock options work — Startup Jobs USA",
    description: "A clear US-focused guide to startup options vs RSUs, vesting, cliffs, strike price, 409A, ISO vs NSO, dilution, and questions to ask. Not financial or legal advice.",
    path: "/guides/startup-equity-and-stock-options",
    body,
  });
}

export function renderIndustriesHub(jobs, generatedAtEt) {
  const open = openJobs(jobs);
  const cards = [
    { path: "/industries/ai-startups-hiring-engineers", title: "Best AI startups hiring engineers", n: groupCompanies(open.filter((j) => hasAiSignal(j) && isEngineeringRole(j))).length, d: "Engineering roles at companies or postings with AI or ML signals in our data." },
    { path: "/industries/remote-fintech-startup-jobs", title: "Remote fintech startup jobs", n: open.filter((j) => hasFintechSignal(j) && isRemoteJob(j)).length, d: "Remote-US finance and payments roles, from official postings." },
    { path: "/industries/highest-paying-startup-sales-jobs", title: "Highest-paying startup sales jobs", n: jobsOverSalary(open.filter(isSalesRole), 0).length, d: "Sales roles ranked only when the source stated a salary." },
    { path: "/industries/product-management-careers", title: "Product management careers at startups", n: open.filter(isPmRole).length, d: "Product manager and related roles from official feeds." },
  ];
  const body = `<h1>Industry-specific startup jobs</h1>
    <p class="lede">Collections built from live official USA listings, not from invented rankings. ${asOf(generatedAtEt)}</p>
    <div class="grid">${cards.map((c) => `<a class="card" href="${c.path}"><h3>${htmlEscape(c.title)}</h3><div class="meta">${c.n} current matches</div><p class="meta">${htmlEscape(c.d)}</p></a>`).join("")}</div>
    ${moreLinks([{href:"/locations",label:"Jobs by city"},{href:"/funding",label:"Funding profiles"},{href:"/blog",label:"Blog"}])}`;
  return layout({
    title: "Industry-specific startup jobs (USA) — Startup Jobs USA",
    description: "Browse AI engineering, remote fintech, sales (with stated pay), and product management jobs at US startups, from official postings.",
    path: "/industries",
    body,
  });
}

export function renderAiEngineersPage(jobs, generatedAtEt) {
  const matches = openJobs(jobs).filter((j) => hasAiSignal(j) && isEngineeringRole(j));
  const companies = groupCompanies(matches);
  const body = `<h1>Best AI startups hiring engineers</h1>
    <p class="lede">US companies with open engineering (or data) roles whose title, company, or official snippet includes an AI or machine-learning signal, or that are well-known AI labs already in our official feeds. This is not a quality ranking or a “best places to work” survey. ${asOf(generatedAtEt)}</p>
    <p>${companies.length} compan${companies.length===1?"y":"ies"} · ${matches.length} open engineering role${matches.length===1?"":"s"} in this snapshot.</p>
    <h2>Companies</h2>
    <div class="grid">${companies.slice(0, 60).map(companyCard).join("") || "<p>No matches in this snapshot.</p>"}</div>
    <h2>Open engineering roles</h2>
    ${listOrNote(matches, "No AI-related engineering roles matched in this snapshot.")}
    ${moreLinks([{href:"/blog/where-to-find-remote-ai-jobs",label:"Remote AI jobs"},{href:"/roles/engineering",label:"All engineering jobs"},{href:"/industries",label:"All industries"}])}`;
  return layout({
    title: "Best AI startups hiring engineers (USA) — Startup Jobs USA",
    description: "US startups and labs with official engineering openings that show AI or machine-learning signals in our job data.",
    path: "/industries/ai-startups-hiring-engineers",
    robots: matches.length ? "index,follow" : "noindex,follow",
    body,
  });
}

export function renderRemoteFintechPage(jobs, generatedAtEt) {
  const matches = openJobs(jobs).filter((j) => hasFintechSignal(j) && isRemoteJob(j));
  const companies = groupCompanies(matches);
  const body = `<h1>Remote fintech startup jobs</h1>
    <p class="lede">Remote-friendly USA roles at payments, banking, payroll, and other finance companies, or postings whose official text includes a finance signal. ${asOf(generatedAtEt)}</p>
    <p>${matches.length} open remote role${matches.length===1?"":"s"} at ${companies.length} compan${companies.length===1?"y":"ies"}.</p>
    <h2>Companies</h2>
    <div class="grid">${companies.slice(0, 48).map(companyCard).join("") || "<p>None in this snapshot.</p>"}</div>
    <h2>Open remote fintech roles</h2>
    ${listOrNote(matches, "No remote fintech matches in this snapshot. Try all fintech-related companies on the company directory or read the fintech blog guide.")}
    ${moreLinks([{href:"/blog/best-fintech-startups-to-work-for",label:"Fintech companies hiring"},{href:"/locations/remote",label:"All remote jobs"},{href:"/industries",label:"Industries"}])}`;
  return layout({
    title: "Remote fintech startup jobs (USA) — Startup Jobs USA",
    description: "Remote US fintech and payments startup jobs, pulled from official employer boards and attributed public feeds.",
    path: "/industries/remote-fintech-startup-jobs",
    robots: matches.length ? "index,follow" : "noindex,follow",
    body,
  });
}

export function renderSalesPayPage(jobs, generatedAtEt) {
  const sales = openJobs(jobs).filter(isSalesRole);
  const stated = jobsOverSalary(sales, 0);
  const body = `<h1>Highest-paying startup sales jobs</h1>
    <p class="lede">Sales roles ranked only where the official source stated an annual USD salary or range. We do not invent on-target earnings, commissions, or base pay. Hourly, monthly, and OTE-only figures are left out. ${asOf(generatedAtEt)}</p>
    ${stated.length
      ? `<p>${stated.length} sales role${stated.length===1?"":"s"} in this snapshot include a stated annual salary. Sorted high to low by the top of that stated range (or the stated figure if there is only one number).</p>
         ${listOrNote(stated, "", 80)}`
      : `<div class="notice"><strong>No sales roles in this snapshot include a stated annual salary.</strong> Most official feeds do not publish pay. We will not estimate it. Browse <a href="/roles/sales">${sales.length} open sales roles</a> without a pay rank, or see <a href="/blog/startup-jobs-that-pay-over-150k">roles in any department with stated pay of $150k or more</a>.</div>`}
    ${moreLinks([{href:"/roles/sales",label:"All sales jobs"},{href:"/blog/highest-paying-startup-engineering-jobs",label:"Engineering pay (stated)"},{href:"/sources",label:"Sources"}])}`;
  return layout({
    title: "Highest-paying startup sales jobs (stated salaries) — Startup Jobs USA",
    description: "US startup sales jobs ranked only when the official source stated an annual salary. If pay is not stated, we say so.",
    path: "/industries/highest-paying-startup-sales-jobs",
    body,
  });
}

export function renderPmPage(jobs, generatedAtEt) {
  const matches = openJobs(jobs).filter(isPmRole);
  const companies = groupCompanies(matches);
  const body = `<h1>Product management careers at startups</h1>
    <p class="lede">Product manager and closely related official titles at US startups. ${asOf(generatedAtEt)}</p>
    <p>${matches.length} open role${matches.length===1?"":"s"} at ${companies.length} compan${companies.length===1?"y":"ies"}.</p>
    <h2>Companies hiring PMs</h2>
    <div class="grid">${companies.slice(0, 48).map(companyCard).join("") || "<p>None in this snapshot.</p>"}</div>
    <h2>Open product roles</h2>
    ${listOrNote(matches, "No product-management titles matched in this snapshot. See all Product department jobs.")}
    ${moreLinks([{href:"/roles/product",label:"All product-department jobs"},{href:"/guides/startup-equity-and-stock-options",label:"Equity guide"},{href:"/industries",label:"Industries"}])}`;
  return layout({
    title: "Product management careers at startups (USA) — Startup Jobs USA",
    description: "Product manager jobs at US startups, from official employer boards and attributed public feeds.",
    path: "/industries/product-management-careers",
    robots: matches.length ? "index,follow" : "noindex,follow",
    body,
  });
}

export function renderFundingHub(jobs, generatedAtEt) {
  const open = openJobs(jobs);
  const withStage = groupCompanies(open).filter((c) => c.stage);
  const cards = FUNDING_PAGES.map((p) => `<a class="card" href="${p.path}"><h3>${htmlEscape(p.title)}</h3></a>`).join("");
  const body = `<h1>Startup funding and company profiles</h1>
    <p class="lede">These pages use only stage, batch, or backer facts that a source in our data already stated. We do not invent funding amounts, investors, or close dates. ${asOf(generatedAtEt)}</p>
    <p>${withStage.length} hiring compan${withStage.length===1?"y has":"ies have"} a stage or batch label from a source (for example a Hacker News Who is hiring comment).</p>
    <div class="grid">${cards}</div>
    <h2>Companies with a stated stage</h2>
    <div class="grid">${withStage.slice(0, 36).map(companyCard).join("")}</div>
    ${moreLinks([{href:"/blog/startups-that-recently-raised-series-a-funding",label:"Series A (stated)"},{href:"/sources",label:"Sources"}])}`;
  return layout({
    title: "Startup funding and company profiles — Startup Jobs USA",
    description: "US startups that are hiring, with funding or stage facts only when an official source in our data states them, including an as-of date.",
    path: "/funding",
    body,
  });
}

export function renderRaisedThisMonth(jobs, generatedAtEt) {
  const body = `<h1>Startups that raised funding this month</h1>
    <p class="lede">${asOf(generatedAtEt)}</p>
    <div class="notice"><strong>We cannot list companies as having raised funding this month.</strong> Our job sources sometimes state a stage (Seed, Series A, a YC batch), but they almost never include a funding close date or amount. We do not use Crunchbase, LinkedIn, or news scrape sites, and we do not auto-match names to SEC Form D filings (the mismatch risk is too high for a public claim). If a source does not give a date in this calendar month, we leave the claim out rather than guess.</div>
    <p>Related pages that stay inside sourced facts:</p>
    <ul>
      <li><a href="/funding/newly-funded-hiring">Companies with an early-stage label that are hiring now</a> (stage as stated, not a raise date)</li>
      <li><a href="/blog/startups-that-recently-raised-series-a-funding">Companies whose source states Series A</a></li>
      <li><a href="/funding/backed-by-major-vc">Companies whose source states a YC batch</a></li>
    </ul>
    ${moreLinks([{href:"/funding",label:"Funding hub"},{href:"/sources",label:"Sources and terms"}])}`;
  return layout({
    title: "Startups that raised funding this month — Startup Jobs USA",
    description: "Why Startup Jobs USA does not invent “raised this month” lists, and where to see hiring companies with a source-stated stage instead.",
    path: "/funding/raised-this-month",
    body,
  });
}

export function renderNewlyFundedHiring(jobs, generatedAtEt) {
  const matches = groupCompanies(openJobs(jobs)).filter((c) => isEarlyStage(c.stage));
  const body = `<h1>Newly funded companies hiring</h1>
    <p class="lede">US companies that are hiring now and whose source states an early stage (pre-seed, seed, Series A, or a YC batch). That is not the same as “raised this week.” We show the label, the source we have, and the as-of date. No amounts unless a source stated one (none of these records currently include an amount). ${asOf(generatedAtEt)}</p>
    <p>${matches.length} compan${matches.length===1?"y":"ies"} match.</p>
    <div class="grid">${matches.slice(0, 80).map(companyCard).join("") || "<p>No companies in this snapshot have both open jobs and an early-stage label from a source.</p>"}</div>
    <h2>Sample open roles</h2>
    ${listOrNote(matches.flatMap((c) => c.jobs).slice(0, 80), "No roles to show.")}
    ${moreLinks([{href:"/funding/raised-this-month",label:"Why we do not date raises"},{href:"/funding/emerging-american-startups",label:"Emerging startups"},{href:"/funding",label:"Funding hub"}])}`;
  return layout({
    robots: matches.length < 10 ? "noindex,follow" : undefined,
    title: "Newly funded companies hiring (USA) — Startup Jobs USA",
    description: "Hiring US startups whose official sources state an early stage such as seed, Series A, or a YC batch, with an as-of date. No invented raise amounts.",
    path: "/funding/newly-funded-hiring",
    body,
  });
}

export function renderMajorVcPage(jobs, generatedAtEt) {
  const matches = groupCompanies(openJobs(jobs)).filter((c) => statedBacker(c.stage));
  const body = `<h1>Startups backed by major venture capital firms</h1>
    <p class="lede">We only name a firm when a source in our data already stated it. In the current dataset, that means Y Combinator batch labels (for example YC W23) typically attached from a Hacker News Who is hiring comment. We do not add Sequoia, a16z, or other firms from memory or from forbidden data sources. ${asOf(generatedAtEt)}</p>
    <p>${matches.length} hiring compan${matches.length===1?"y is":"ies are"} labeled with a YC batch in our sources.</p>
    <div class="grid">${matches.slice(0, 80).map((c) => {
      const b = statedBacker(c.stage);
      return `<a class="card" href="/companies/${encodeURIComponent(c.slug)}"><h3>${htmlEscape(c.company)}</h3><div class="meta">${c.open} open roles · ${htmlEscape(b.label)} · ${htmlEscape(b.firm)}</div></a>`;
    }).join("") || "<p>No YC batch labels are present in this snapshot.</p>"}</div>
    ${moreLinks([{href:"/funding/emerging-american-startups",label:"Emerging startups"},{href:"/sources",label:"Sources"}])}`;
  return layout({
    robots: matches.length < 10 ? "noindex,follow" : undefined,
    title: "Startups backed by major venture capital firms — Startup Jobs USA",
    description: "Hiring US startups whose sources state a major backer. Today that list is YC-backed companies with a stated batch label.",
    path: "/funding/backed-by-major-vc",
    body,
  });
}

const WELL_KNOWN = new Set(["Stripe","Notion","Airtable","Discord","OpenAI","Anthropic","Ramp","Linear","Perplexity","Harvey","Mercury","Gusto"]);

export function renderEmergingPage(jobs, generatedAtEt) {
  const matches = groupCompanies(openJobs(jobs))
    .filter((c) => isEarlyStage(c.stage) && !WELL_KNOWN.has(c.company));
  const body = `<h1>Emerging American startups to watch</h1>
    <p class="lede">A watch list, not an award. These are US companies currently hiring on Startup Jobs USA, excluding a short list of very well-known core boards, whose source states an early stage (pre-seed, seed, Series A, or a YC batch). We are not rating culture, growth, or investment quality. ${asOf(generatedAtEt)}</p>
    <p>${matches.length} compan${matches.length===1?"y":"ies"}.</p>
    <div class="grid">${matches.slice(0, 80).map(companyCard).join("") || "<p>No early-stage labels in this snapshot.</p>"}</div>
    ${moreLinks([{href:"/funding/newly-funded-hiring",label:"Early-stage hiring"},{href:"/companies",label:"All companies"},{href:"/blog/best-startups-to-work-for-in-america",label:"Startups hiring in America"}])}`;
  return layout({
    robots: matches.length < 10 ? "noindex,follow" : undefined,
    title: "Emerging American startups to watch — Startup Jobs USA",
    description: "Early-stage US startups currently hiring, shown only with source-stated stage labels and live official jobs. Not a quality ranking.",
    path: "/funding/emerging-american-startups",
    body,
  });
}

export {
  openJobs, groupCompanies, hasAiSignal, isEngineeringRole, hasFintechSignal,
  isSalesRole, isPmRole, isRemoteJob, hasStatedSalary, jobsOverSalary,
  normalizeStage, isSeriesA, isEarlyStage, statedBacker, countByMetro,
  jobsInMetro, findMetro, METROS, BLOG_POSTS, listOrNote, moreLinks, asOf as asOfLine,
};
