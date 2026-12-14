// Server-side homepage render (Dec 12 2026 SEO move #3): bakes live counts, the
// snapshot date, featured official listings and trust copy into "/" so crawlers
// never see "Loading official listings…" or "— open roles". Data comes from KV
// keys refreshed by the cron pipeline (siteMeta, homeFeatured), so it auto-updates.
import { htmlEscape } from "./board.js";
import { cleanCompany } from "./jobld.js";

const FEATURED_N = 12;

function ts(j) { const t = Date.parse(j.publishedAt || j.firstSeen || ""); return Number.isFinite(t) ? t : 0; }

/** Newest open jobs, official employer (ATS) postings first, one per company. */
export function buildHomeFeatured(jobs) {
  const open = (jobs || []).filter((j) => j && j.status !== "closed" && j.companySlug && j.slug && j.title);
  open.sort((a, b) => ((b.sourceKind === "ats") - (a.sourceKind === "ats")) || (ts(b) - ts(a)));
  const seen = new Set();
  const out = [];
  for (const j of open) {
    if (seen.has(j.companySlug)) continue;
    seen.add(j.companySlug);
    out.push({ t: j.title, c: cleanCompany(j.company, j.companySlug), cs: j.companySlug, s: j.slug, loc: j.location || "", w: j.workplace || "", p: j.publishedAt || j.firstSeen || "", ats: j.sourceKind === "ats" });
    if (out.length >= FEATURED_N) break;
  }
  return out;
}

const fmtN = (n) => Number(n || 0).toLocaleString("en-US");

function ago(iso, nowMs) {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "";
  const d = Math.floor((nowMs - t) / 86400000);
  return d <= 0 ? "Posted today" : d === 1 ? "Posted 1 day ago" : "Posted " + d + " days ago";
}

function initials(name) { return String(name || "S").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "S"; }

export function featuredHtml(list, nowMs = Date.now()) {
  return (list || []).map((j) => {
    const href = "/jobs/" + encodeURIComponent(j.cs) + "/" + encodeURIComponent(j.s);
    const bits = [htmlEscape(j.loc), j.w ? '<span class="pill">' + htmlEscape(j.w) + "</span>" : "", htmlEscape(ago(j.p, nowMs)), j.ats ? "Official company posting" : ""].filter(Boolean).join(" · ");
    return '<article class="job-row ssr-job"><span class="logo sm" style="background:#334155">' + htmlEscape(initials(j.c)) + '</span>'
      + '<span class="job-main"><a class="job-title" href="' + href + '">' + htmlEscape(j.t) + '</a>'
      + '<span class="job-sub"><strong>' + htmlEscape(j.c) + "</strong> · " + bits + "</span></span>"
      + '<span class="job-actions"><a class="btn apply-btn" href="' + href + '">View job</a></span></article>';
  }).join("");
}

/** Rewrites the static index.html asset with live numbers and listings. */
/** Crawlable "browse by city / state / role" block: links only to hubs that are indexable right now. */
export function hubLinksHtml(h) {
  if (!h) return "";
  const li = (x) => '<li style="margin:0"><a href="' + htmlEscape(x.p) + '" style="color:inherit;text-decoration:underline;text-underline-offset:3px">' + htmlEscape(x.l) + "</a>" + (x.n ? ' <span style="opacity:.7">(' + fmtN(x.n) + ")</span>" : "") + "</li>";
  const grp = (title, list) => (list && list.length) ? '<h3 style="font-size:1em;margin:14px 0 6px">' + title + '</h3><ul style="list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px 16px">' + list.map(li).join("") + "</ul>" : "";
  const body = grp("Startup jobs by city", h.metros) + grp("Startup jobs by role", h.roles) + grp("Startup jobs by state", h.states) + grp("Popular searches: role + city", h.combos);
  if (!body) return "";
  return '<section class="hub-links" aria-labelledby="hub-links-h" style="max-width:1120px;margin:28px auto 0;padding:18px 16px 4px;border-top:1px solid rgba(127,127,127,.35);font:15px/1.6 system-ui,-apple-system,\'Segoe UI\',sans-serif;color:inherit"><h2 id="hub-links-h" style="font-size:1.15em;margin:0 0 4px;font-weight:700">Browse startup jobs by city, state and role</h2>' + body + '<p style="margin:12px 0 0"><a href="/locations" style="color:inherit;text-decoration:underline">All locations</a> · <a href="/roles" style="color:inherit;text-decoration:underline">All roles</a> · <a href="/companies" style="color:inherit;text-decoration:underline">All startups hiring</a></p></section>';
}

export function renderHome(assetRes, meta, featured, nowMs = Date.now(), hubs = null) {
  const n = fmtN(meta && meta.totalOpen), c = fmtN(meta && meta.totalCompanies), r = fmtN(meta && meta.totalRemote);
  const et = (meta && meta.generatedAtEt) || "";
  const day = et.split(" · ")[0] || "";
  const has = !!(meta && meta.totalOpen);
  const title = has ? "Startup Jobs USA: " + n + " Open Roles, Official Links, No Recruiter Spam" : "Startup Jobs USA: Official Links to US Startup Jobs, No Recruiter Spam";
  const desc = has
    ? n + " open US startup jobs at " + c + " startups, " + r + " remote. Direct links to official company job postings. No recruiter spam, no sign-up wall. Updated " + day + "."
    : "Open US startup jobs with direct links to official company job postings. No recruiter spam, no sign-up wall. Updated daily.";
  const lede = "<strong>Direct links to official company job postings. No recruiter spam.</strong> " + (has ? n + " open roles at " + c + " US startups, including " + r + " remote-friendly jobs, " : "Open US startup roles, including remote-US jobs, ") + "refreshed daily from company career pages and public feeds. Every Apply link goes to the original posting.";
  const cards = featuredHtml(featured, nowMs);
  const setText = (v) => ({ element(el) { el.setInnerContent(v); } });
  let rw = new HTMLRewriter()
    .on("title", setText(title))
    .on('meta[name="description"]', { element(el) { el.setAttribute("content", desc); } })
    .on('meta[property="og:description"]', { element(el) { el.setAttribute("content", desc); } })
    .on('meta[name="twitter:description"]', { element(el) { el.setAttribute("content", desc); } })
    .on('meta[property="og:title"]', { element(el) { el.setAttribute("content", title); } })
    .on('meta[name="twitter:title"]', { element(el) { el.setAttribute("content", title); } })
    .on("#heroLede", { element(el) { el.setInnerContent(lede, { html: true }); } });
  if (has) {
    rw = rw
      .on("#heroH1", { element(el) { el.setInnerContent("<span>Startup jobs USA</span> — " + n + " open roles, direct from official company postings", { html: true }); } })
      .on("#statJobs", setText(n))
      .on("#statCompanies", setText(c))
      .on("#statRemote", setText(r))
      .on("#statUpdated", setText("Snapshot " + et))
      .on("#footUpdated", setText("Official snapshot: " + et));
  }
  if (cards) {
    rw = rw
      .on("#jobList", { element(el) { el.setInnerContent(cards, { html: true }); } })
      .on("#loadingState", { element(el) { el.setAttribute("hidden", ""); } })
      .on("#resultCount", setText("· Latest " + (featured || []).length + " of " + n + " open roles"));
  }
  const hubHtml = hubLinksHtml(hubs);
  if (hubHtml) rw = rw.on("section.related-tools", { element(el) { el.before(hubHtml, { html: true }); } });
  const headers = new Headers(assetRes.headers);
  headers.delete("etag"); headers.delete("content-length"); headers.delete("last-modified");
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "public, max-age=300");
  return rw.transform(new Response(assetRes.body, { status: assetRes.status, headers }));
}
