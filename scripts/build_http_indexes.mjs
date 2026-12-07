// Build KV keys used by the HTTP path: siteMeta, companyIndex, rolesIndex, jshard:*, page:*.
// Usage: node scripts/build_http_indexes.mjs /tmp/catalog.json /tmp/snap.json /tmp/http-index-bulk.json
import { readFileSync, writeFileSync } from "node:fs";
import { renderCompaniesIndex, renderRolesIndex, renderRolePage, renderSourcesPage } from "../src/pages.js";
import { renderGuidesIndex, renderEntryLevelPage, renderInternshipsPage, renderEquityGuide, renderIndustriesHub, renderAiEngineersPage, renderRemoteFintechPage, renderSalesPayPage, renderPmPage, renderFundingHub, renderRaisedThisMonth, renderNewlyFundedHiring, renderMajorVcPage, renderEmergingPage } from "../src/content.js";
import { renderBlogIndex, renderBlogPost } from "../src/blog.js";
import { renderLocationsHub, renderLocationPage, renderLocationRolePage } from "../src/locations.js";
import { METROS, BLOG_POSTS, openLandingJobs } from "../src/filters.js";
import { DEPT_SLUGS } from "../src/board.js";

const JSHARD_COUNT = 16;
function jobShardIndex(cslug) {
  let h = 0;
  const s = String(cslug || "");
  for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0;
  return (h >>> 0) % JSHARD_COUNT;
}

function roleCounts(allJobs) {
  const counts = {};
  for (const j of allJobs || []) {
    const d = j.dept || "Operations";
    counts[d] = counts[d] || { open: 0, closed: 0 };
    if (j.status === "open") counts[d].open++; else counts[d].closed++;
  }
  return counts;
}

const [catalogPath, snapPath, outPath] = process.argv.slice(2);
const cat = JSON.parse(readFileSync(catalogPath, "utf8"));
const snap = JSON.parse(readFileSync(snapPath, "utf8"));
const et = snap.generatedAtEt || cat.generatedAtEt || "";
const companyList = cat.companies || [];
const allForSitemap = cat.jobs || [];
const snapJobs = snap.jobs || [];

const items = [];
const putJson = (key, value) => items.push({ key, value: JSON.stringify(value) });
const putText = (key, value) => items.push({ key, value });

putJson("siteMeta", { generatedAt: snap.generatedAt, generatedAtEt: et, count: snap.count || snapJobs.length });
const index = {};
for (const c of companyList) if (c && c.slug) index[c.slug] = c;
putJson("companyIndex", index);
putJson("rolesIndex", roleCounts(allForSitemap));

const shards = Array.from({ length: JSHARD_COUNT }, () => []);
const descBy = new Map();
for (const j of snapJobs) descBy.set(String(j.companySlug || "") + "/" + String(j.slug || ""), j);
const seen = new Set();
for (const j of allForSitemap) {
  const k = String(j.companySlug || "") + "/" + String(j.slug || "");
  seen.add(k);
  const rec = descBy.has(k) ? { ...j, ...descBy.get(k) } : j;
  shards[jobShardIndex(j.companySlug)].push(rec);
}
for (const j of snapJobs) {
  const k = String(j.companySlug || "") + "/" + String(j.slug || "");
  if (seen.has(k)) continue;
  shards[jobShardIndex(j.companySlug)].push(j);
}
for (let i = 0; i < JSHARD_COUNT; i++) putJson("jshard:" + i.toString(16), shards[i]);

const jobs = openLandingJobs(allForSitemap, snapJobs);
const pages = {
  "/sources": renderSourcesPage(),
  "/companies": renderCompaniesIndex(companyList, et),
  "/roles": renderRolesIndex(roleCounts(allForSitemap), et),
  "/guides": renderGuidesIndex(et),
  "/guides/startup-jobs-with-no-experience": renderEntryLevelPage(jobs, et),
  "/guides/startup-internships": renderInternshipsPage(jobs, et),
  "/guides/startup-equity-and-stock-options": renderEquityGuide(et),
  "/industries": renderIndustriesHub(jobs, et),
  "/industries/ai-startups-hiring-engineers": renderAiEngineersPage(jobs, et),
  "/industries/remote-fintech-startup-jobs": renderRemoteFintechPage(jobs, et),
  "/industries/highest-paying-startup-sales-jobs": renderSalesPayPage(jobs, et),
  "/industries/product-management-careers": renderPmPage(jobs, et),
  "/funding": renderFundingHub(jobs, et),
  "/funding/raised-this-month": renderRaisedThisMonth(jobs, et),
  "/funding/newly-funded-hiring": renderNewlyFundedHiring(jobs, et),
  "/funding/backed-by-major-vc": renderMajorVcPage(jobs, et),
  "/funding/emerging-american-startups": renderEmergingPage(jobs, et),
  "/blog": renderBlogIndex(et),
  "/locations": renderLocationsHub(jobs, et),
};
for (const [dept, slug] of Object.entries(DEPT_SLUGS)) {
  const list = allForSitemap.filter((j) => (j.dept || "Operations") === dept);
  pages["/roles/" + slug] = renderRolePage(dept, list, et);
}
for (const post of BLOG_POSTS || []) {
  const html = renderBlogPost(post.slug, jobs, et);
  if (html) pages["/blog/" + post.slug] = html;
}
for (const m of METROS || []) {
  const html = renderLocationPage(m.slug, jobs, et);
  if (html) pages["/locations/" + m.slug] = html;
  for (const [dept, slug] of Object.entries(DEPT_SLUGS)) {
    const html2 = renderLocationRolePage(m.slug, slug, jobs, et);
    if (html2) pages["/locations/" + m.slug + "/" + slug] = html2;
  }
}
let pageCount = 0;
for (const [path, html] of Object.entries(pages)) {
  if (html) { putText("page:" + path, html); pageCount++; }
}

writeFileSync(outPath, JSON.stringify(items));
const bytes = items.reduce((n, it) => n + it.value.length, 0);
console.log(JSON.stringify({ keys: items.length, pages: pageCount, shards: JSHARD_COUNT, bytes }));
