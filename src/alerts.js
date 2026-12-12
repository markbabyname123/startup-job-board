// Startup Jobs USA email job alerts: signup (double opt-in), manage/unsubscribe, matching, daily digest.
// Backed by Cloudflare D1 (binding DB). Job data comes from the KV key "alertfeed", which the
// existing refresh pipeline rebuilds every time it rebuilds the snapshot (see rebuildSnapshot).
import { SITE, htmlEscape as esc } from "./board.js";
import { layout } from "./pages.js";
import { getSender, mailMode, fromAddress, budgetLeft, addBudget } from "./mail.js";

export const ALERT_CRON = "10,40 * * * *";
export const DEPTS = ["Engineering", "Product", "Design", "Data", "Sales", "Marketing", "Operations"];
export const LEVELS = ["Intern / New grad", "Junior", "Mid", "Senior", "Staff", "Director+"];
export const WORKPLACES = ["any", "Remote", "Hybrid", "On-site"];
const FEED_WINDOW_MS = 72 * 3600 * 1000;
const FEED_CAP = 800;
const DIGEST_MAX_JOBS = 20;
const TICK_BATCH = 25;
const SEND_AFTER_HOUR_ET = 8;
const CONFIRM_RESERVE = 15;
const PENDING_TTL_DAYS = 7;

// ---------------------------------------------------------------- helpers
const enc = new TextEncoder();
function b64url(bytes) {
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function newToken() { return b64url(crypto.getRandomValues(new Uint8Array(24))); }
async function sha256hex(s) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hmacHex(key, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function getSalt(env) {
  let row = await env.DB.prepare("SELECT v FROM meta WHERE k='salt'").first();
  if (!row) {
    await env.DB.prepare("INSERT OR IGNORE INTO meta (k,v) VALUES ('salt', ?)").bind(newToken() + newToken()).run();
    row = await env.DB.prepare("SELECT v FROM meta WHERE k='salt'").first();
  }
  return row.v;
}
const nowIso = () => new Date().toISOString();
function dayEt(ts = Date.now()) {
  return new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}
function hourEt(ts = Date.now()) {
  return parseInt(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false }).format(new Date(ts)), 10) % 24;
}

export function enabled(env) { return env.ALERTS_ENABLED === "1" && !!env.DB; }
export function postalAddress(env) { return env.MAIL_POSTAL_ADDRESS || "[MAILING ADDRESS PLACEHOLDER]"; }
export function addressIsPlaceholder(env) { return /PLACEHOLDER/i.test(postalAddress(env)); }
// Real sending is refused until a real postal address is configured (CAN-SPAM).
export function canSendReal(env) { return mailMode(env) === "dryrun" || !addressIsPlaceholder(env); }

// ---------------------------------------------------------------- validation
export function normEmail(raw) {
  const e = String(raw || "").trim().toLowerCase();
  if (e.length < 6 || e.length > 254) return null;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/.test(e)) return null;
  if (e.includes("..") || e.split("@")[0].length > 64) return null;
  return e;
}
function cleanTerm(s, max) {
  return String(s || "").normalize("NFKC").replace(/[^\p{L}\p{N} +#.&/'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
function splitTerms(raw, maxItems, maxLen) {
  const out = [];
  for (const part of String(raw || "").split(/[,\n;]/)) {
    const t = cleanTerm(part, maxLen);
    if (t.length >= 2 && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    if (out.length >= maxItems) break;
  }
  return out;
}
function pickEnum(vals, allowed) {
  const arr = Array.isArray(vals) ? vals : (vals == null || vals === "" ? [] : [vals]);
  return [...new Set(arr.map(String).filter((v) => allowed.includes(v)))];
}
export function parseCriteria(f) {
  return {
    keywords: splitTerms(f.keywords, 5, 40),
    depts: pickEnum(f.depts, DEPTS),
    levels: pickEnum(f.levels, LEVELS),
    workplace: WORKPLACES.includes(f.workplace) ? f.workplace : "any",
    locations: splitTerms(f.locations, 3, 40),
    include_remote: f.include_remote === "1" || f.include_remote === "on" || f.include_remote === true ? 1 : 0,
  };
}

// ---------------------------------------------------------------- matching (pure)
function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
export function compileCriteria(c) {
  const kw = (c.keywords || []).map((k) => new RegExp("(?<![a-z0-9])" + escRe(k.toLowerCase()), "i"));
  const loc = (c.locations || []).map((k) => new RegExp("(?<![a-z0-9])" + escRe(k.toLowerCase()) + "(?![a-z0-9])", "i"));
  return { kw, loc, depts: c.depts || [], levels: c.levels || [], workplace: c.workplace || "any", includeRemote: !!c.include_remote };
}
export function jobMatches(cc, j) {
  if (cc.depts.length && !cc.depts.includes(j.dept)) return false;
  if (cc.levels.length && !cc.levels.includes(j.level)) return false;
  if (cc.workplace !== "any" && j.workplace !== cc.workplace) return false;
  if (cc.loc.length) {
    const hit = cc.loc.some((r) => r.test(j.location || ""));
    if (!hit && !(cc.includeRemote && j.workplace === "Remote")) return false;
  }
  if (cc.kw.length) {
    const hay = (j.title || "") + " " + (j.company || "");
    if (!cc.kw.some((r) => r.test(hay))) return false;
  }
  return true;
}
export function matchJobs(criteria, jobs, { sinceIso, sentIds }) {
  const cc = compileCriteria(criteria);
  const out = [];
  for (const j of jobs) {
    if (!j.id || sentIds.has(j.id)) continue;
    if (sinceIso && (j.firstSeen || "") < sinceIso) continue;
    if (jobMatches(cc, j)) out.push(j);
  }
  out.sort((a, b) => (b.firstSeen || "").localeCompare(a.firstSeen || ""));
  return out;
}

// Called from rebuildSnapshot: a compact list of jobs first seen in the last 72 hours.
export function buildAlertFeed(openJobs, generatedAt) {
  const cutoff = new Date(Date.now() - FEED_WINDOW_MS).toISOString();
  const jobs = [];
  for (const j of openJobs) {
    if (!j.firstSeen || j.firstSeen < cutoff || !j.id || !j.slug) continue;
    jobs.push({
      id: j.id, slug: j.slug, companySlug: j.companySlug || "", company: j.company || "", title: j.title || "",
      location: j.location || "", workplace: j.workplace || "", dept: j.dept || "", level: j.level || "",
      firstSeen: j.firstSeen, salText: j.salText || "", stage: j.stage || "",
    });
  }
  jobs.sort((a, b) => b.firstSeen.localeCompare(a.firstSeen));
  return { generatedAt, count: Math.min(jobs.length, FEED_CAP), jobs: jobs.slice(0, FEED_CAP) };
}

// ---------------------------------------------------------------- rate limiting
async function hit(env, key, limit, ttlSec) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  await env.DB.prepare(
    "INSERT INTO rl (k,n,exp) VALUES (?,1,?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN exp < ? THEN 1 ELSE n + 1 END, exp = CASE WHEN exp < ? THEN ? ELSE exp END"
  ).bind(key, exp, Math.floor(Date.now() / 1000), Math.floor(Date.now() / 1000), exp).run();
  const row = await env.DB.prepare("SELECT n FROM rl WHERE k=?").bind(key).first();
  return !row || row.n <= limit;
}
async function clientKey(env, request) {
  let ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (ip.includes(":")) { // IPv6: rate-limit per /64 network, since one household can use many addresses
    const parts = ip.split(":");
    if (ip.includes("::")) { const i = ip.indexOf("::"); const head = ip.slice(0, i).split(":").filter(Boolean); ip = head.slice(0, 4).join(":") + "/64"; }
    else ip = parts.slice(0, 4).join(":") + "/64";
  }
  return (await sha256hex((await getSalt(env)) + "|ip|" + ip)).slice(0, 24);
}

// ---------------------------------------------------------------- emails
function unsubUrl(token) { return `${SITE}/alerts/unsubscribe?t=${encodeURIComponent(token)}`; }
function manageUrl(token) { return `${SITE}/alerts/manage?t=${encodeURIComponent(token)}`; }

function footerText(env, token) {
  return [
    "",
    "--",
    "You get this because you signed up for Startup Jobs USA job alerts at startupjobsusa.com (USA only).",
    "Your email is used only for these alerts and is never shared.",
    "Unsubscribe in one click: " + unsubUrl(token),
    "Change your alert: " + manageUrl(token),
    "Startup Jobs USA, " + postalAddress(env),
  ].join("\n");
}
function footerHtml(env, token) {
  return `<hr style="border:none;border-top:1px solid #e6e8ec;margin:24px 0">
<p style="font-size:12px;color:#667085;line-height:1.6;margin:0">You get this because you signed up for Startup Jobs USA job alerts at startupjobsusa.com (USA only). Your email is used only for these alerts and is never shared.<br>
<a href="${esc(unsubUrl(token))}">Unsubscribe in one click</a> &middot; <a href="${esc(manageUrl(token))}">Change your alert</a><br>
Startup Jobs USA, ${esc(postalAddress(env))}</p>`;
}
function unsubHeaders(token) {
  return { "List-Unsubscribe": `<${unsubUrl(token)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
}

export function renderConfirmEmail(env, confirmToken, manageToken) {
  const link = `${SITE}/alerts/confirm?t=${encodeURIComponent(confirmToken)}`;
  const text = `Confirm your Startup Jobs USA job alert\n\nSomeone (hopefully you) asked for email alerts about new startup jobs on Startup Jobs USA. Confirm by opening this link:\n${link}\n\nIf you did not ask for this, ignore this email. You will not get any alerts and we will delete the request in ${PENDING_TTL_DAYS} days.\n\nStartup Jobs USA, ${postalAddress(env)}\nNot interested? ${unsubUrl(manageToken)}`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;color:#0b1220"><h2 style="margin:0 0 12px">Confirm your job alert</h2>
<p>Someone (hopefully you) asked for email alerts about new startup jobs on Startup Jobs USA.</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#1d4ed8;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">Confirm my alert</a></p>
<p style="font-size:13px;color:#667085">If you did not ask for this, ignore this email. You will not get any alerts and the request is deleted in ${PENDING_TTL_DAYS} days.</p>
<p style="font-size:12px;color:#667085">Startup Jobs USA, ${esc(postalAddress(env))}<br><a href="${esc(unsubUrl(manageToken))}">Not interested</a></p></div>`;
  return { subject: "Confirm your Startup Jobs USA job alert", text, html, headers: unsubHeaders(manageToken) };
}
export function renderManageEmail(env, manageToken) {
  const text = `You already have a Startup Jobs USA job alert for this address.\n\nChange or stop it here: ${manageUrl(manageToken)}\nUnsubscribe in one click: ${unsubUrl(manageToken)}\n\nStartup Jobs USA, ${postalAddress(env)}`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;color:#0b1220"><p>You already have a Startup Jobs USA job alert for this address.</p><p><a href="${esc(manageUrl(manageToken))}">Change or stop your alert</a> &middot; <a href="${esc(unsubUrl(manageToken))}">Unsubscribe in one click</a></p><p style="font-size:12px;color:#667085">Startup Jobs USA, ${esc(postalAddress(env))}</p></div>`;
  return { subject: "Your Startup Jobs USA job alert", text, html, headers: unsubHeaders(manageToken) };
}
function describeCriteria(c) {
  const parts = [];
  if (c.keywords.length) parts.push("keywords: " + c.keywords.join(", "));
  if (c.depts.length) parts.push("categories: " + c.depts.join(", "));
  if (c.levels.length) parts.push("seniority: " + c.levels.join(", "));
  if (c.workplace !== "any") parts.push("workplace: " + c.workplace);
  if (c.locations.length) parts.push("location: " + c.locations.join(", ") + (c.include_remote ? " (or remote)" : ""));
  return parts.length ? parts.join(" | ") : "all new jobs";
}
function jobUrl(j) { return `${SITE}/jobs/${encodeURIComponent(j.companySlug)}/${encodeURIComponent(j.slug)}`; }

export function renderDigest(env, manageToken, criteria, matches) {
  const shown = matches.slice(0, DIGEST_MAX_JOBS);
  const more = matches.length - shown.length;
  const n = matches.length;
  const subject = `${n} new startup job${n === 1 ? "" : "s"} on Startup Jobs USA`;
  const meta = (j) => [j.location, j.workplace, j.level, j.salText ? j.salText + " (stated)" : ""].filter(Boolean).join(" | ");
  const text = [
    `${n} new job${n === 1 ? "" : "s"} matching your alert (${describeCriteria(criteria)}):`,
    "",
    ...shown.map((j) => `${j.title} at ${j.company}\n  ${meta(j)}\n  ${jobUrl(j)}`),
    more > 0 ? `\n...and ${more} more. See all current jobs: ${SITE}/` : "",
    footerText(env, manageToken),
  ].join("\n");
  const html = `<div style="font-family:system-ui,sans-serif;max-width:600px;color:#0b1220">
<h2 style="margin:0 0 6px">${n} new job${n === 1 ? "" : "s"} for you</h2>
<p style="color:#667085;font-size:13px;margin:0 0 16px">Your alert: ${esc(describeCriteria(criteria))}</p>
${shown.map((j) => `<div style="border:1px solid #e6e8ec;border-radius:10px;padding:12px 14px;margin:0 0 10px"><a href="${esc(jobUrl(j))}" style="font-weight:700;font-size:16px;color:#1d4ed8;text-decoration:none">${esc(j.title)}</a><div style="font-size:14px;margin-top:2px">${esc(j.company)}</div><div style="font-size:13px;color:#667085;margin-top:2px">${esc(meta(j))}</div></div>`).join("")}
${more > 0 ? `<p><a href="${esc(SITE + "/")}">See ${more} more on Startup Jobs USA</a></p>` : ""}
${footerHtml(env, manageToken)}</div>`;
  return { subject, text, html, headers: unsubHeaders(manageToken) };
}

// ---------------------------------------------------------------- pages
const FORM_CSS = `
.af{max-width:640px}.af h1{margin:16px 0 10px}
.af label.f{display:block;font-weight:600;font-size:14px;margin:18px 0 6px}
.af input[type=email],.af input[type=text]{width:100%;padding:14px 14px;border:1px solid var(--border);border-radius:12px;background:var(--bg);color:var(--ink);font:inherit;font-size:16px;box-sizing:border-box}
.af .opts{display:flex;flex-wrap:wrap;gap:8px 16px}.af .opts label{font-size:14px;display:flex;gap:6px;align-items:center}
.af small,.af .hint{color:var(--muted);font-size:12.5px}
.af button,.af button.cta-btn{display:inline-flex;align-items:center;justify-content:center;background:var(--accent);color:#fff;border:0;border-radius:12px;padding:16px 28px;font:inherit;font-weight:800;font-size:18px;line-height:1.2;cursor:pointer;margin-top:16px;min-height:52px;letter-spacing:-.01em;width:100%;box-sizing:border-box}
@media(min-width:721px){.af button.cta-btn{width:auto;min-width:280px}}
.af button.ghost{background:transparent;color:var(--accent);border:1px solid var(--border);margin-left:8px;width:auto;font-size:14px;font-weight:700;padding:10px 14px;min-height:0}
.af button.danger{background:transparent;color:#b42318;border:1px solid var(--border);width:auto;font-size:14px;font-weight:700;padding:10px 14px;min-height:0}
.af .filters{margin-top:28px;padding-top:8px;border-top:1px solid var(--border)}
.hp{position:absolute;left:-5000px;height:0;overflow:hidden}.err{background:#fef3f2;border:1px solid #fecdca;color:#b42318;border-radius:10px;padding:10px 14px;margin:12px 0}
.ok{background:var(--greenbg);color:var(--green);border-radius:10px;padding:12px 14px;margin:12px 0}
`;
const NOINDEX = { "x-robots-tag": "noindex, nofollow" };
function htmlResp(body, status = 200, extra = {}) {
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "same-origin", ...extra } });
}
function page({ title, body, path, index = false }) {
  return layout({ title, description: "Get an email when new USA startup jobs match your keywords, role, location, and seniority.", path, robots: index ? "index,follow" : "noindex,nofollow", body: `<style>${FORM_CSS}</style>${body}` });
}
function checks(name, all, sel) {
  return `<div class="opts">${all.map((v) => `<label><input type="checkbox" name="${name}" value="${esc(v)}"${sel.includes(v) ? " checked" : ""}> ${esc(v)}</label>`).join("")}</div>`;
}
function formBody(env, { mode, v, token, ts, error, notice }) {
  const manage = mode === "manage";
  const c = v || { keywords: [], depts: [], levels: [], workplace: "any", locations: [], include_remote: 0 };
  const pa = postalAddress(env);
  const submitBtn = `<button class="cta-btn" type="submit">${manage ? "Save changes" : "Create my alert"}</button>`;
  return `<div class="af prose"><h1>${manage ? "Manage your job alert" : "Get job alerts by email"}</h1>
${error ? `<div class="err" role="alert">${esc(error)}</div>` : ""}${notice ? `<div class="ok">${esc(notice)}</div>` : ""}
<form method="post" action="${manage ? "/api/alerts/update" : "/api/alerts/subscribe"}" autocomplete="on">
${manage ? `<input type="hidden" name="t" value="${esc(token)}">` : `<label class="f" for="email" style="margin-top:8px">Email</label><input id="email" name="email" type="email" required maxlength="254" autocomplete="email" value="${esc(c.email || "")}" placeholder="you@example.com">`}
${manage ? "" : `<input type="hidden" name="ts" value="${esc(ts)}"><input type="hidden" name="src" id="alert-src" value="">`}
${submitBtn}
${manage ? "" : `<p class="hint" style="margin:8px 0 0">You'll get new startup job emails. Unsubscribe anytime.</p>`}
<div class="hp" aria-hidden="true"><label>Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
<div class="filters">
<p class="hint" style="margin:0 0 4px">Optional: narrow what you get. Leave these blank to get all new jobs. Free daily digest, only on days with new matches.</p>
<label class="f" for="keywords">Keywords <small>(optional, up to 5, separated by commas)</small></label>
<input id="keywords" name="keywords" type="text" maxlength="200" value="${esc((c.keywords || []).join(", "))}" placeholder="python, growth, customer success">
<label class="f">Category <small>(optional, pick any)</small></label>${checks("depts", DEPTS, c.depts || [])}
<label class="f">Seniority <small>(optional, pick any)</small></label>${checks("levels", LEVELS, c.levels || [])}
<label class="f">Workplace</label><div class="opts">${WORKPLACES.map((w) => `<label><input type="radio" name="workplace" value="${esc(w)}"${(c.workplace || "any") === w ? " checked" : ""}> ${w === "any" ? "Any" : esc(w)}</label>`).join("")}</div>
<label class="f" for="locations">Location <small>(optional city or state, up to 3, separated by commas)</small></label>
<input id="locations" name="locations" type="text" maxlength="200" value="${esc((c.locations || []).join(", "))}" placeholder="Austin, CA, New York">
<div class="opts" style="margin-top:8px"><label><input type="checkbox" name="include_remote" value="1"${c.include_remote ? " checked" : ""}> Also include remote jobs</label></div>
${submitBtn}
${manage ? "" : `<p class="hint" style="margin:8px 0 0">You'll get new startup job emails. Unsubscribe anytime.</p>`}
</div>
</form>
${manage ? `<form method="post" action="/api/alerts/unsubscribe" style="display:inline"><input type="hidden" name="t" value="${esc(token)}"><button class="ghost" type="submit">Unsubscribe</button></form>
<form method="post" action="/api/alerts/delete" style="display:inline" onsubmit="return confirm('Delete your alert and your email address from Startup Jobs USA?')"><input type="hidden" name="t" value="${esc(token)}"><button class="danger" type="submit">Delete my data</button></form>` : ""}
<h2>Privacy</h2><p class="hint">USA only. We use your email address only to send you the job alerts you asked for and to confirm or manage them. We never sell or share it. Every email has a one-click unsubscribe link, and you can delete your data any time from the manage page. We keep an unsubscribed address on a suppression list (nothing else) so we do not email it again, unless you delete it.</p>
<p class="hint">Startup Jobs USA, ${esc(pa)}</p></div>`;
}
function simplePage(title, msg, path, status = 200, extra = "") {
  return htmlResp(page({ title: title + " — Startup Jobs USA", path, body: `<div class="af prose"><h1>${esc(title)}</h1><p class="lede">${msg}</p>${extra}<p><a href="/">Back to Startup Jobs USA</a></p></div>` }), status, NOINDEX);
}

// ---------------------------------------------------------------- request handling
async function readForm(request) {
  const ct = request.headers.get("content-type") || "";
  const len = parseInt(request.headers.get("content-length") || "0", 10);
  if (len > 20000) return null;
  try {
    if (ct.includes("application/json")) {
      const j = await request.json();
      return j && typeof j === "object" ? j : null;
    }
    const fd = await request.formData();
    const o = {};
    for (const [k, v] of fd.entries()) {
      if (typeof v !== "string") continue;
      if (k in o) o[k] = [].concat(o[k], v); else o[k] = v;
    }
    // multi-value fields should always be arrays
    for (const k of ["depts", "levels"]) if (k in o && !Array.isArray(o[k])) o[k] = [o[k]];
    return o;
  } catch { return null; }
}
// CSRF check. Browsers send "Origin: null" on a form POST from a page served with referrer-policy no-referrer, so the
// pages now use same-origin (real Origin is sent) and "null" is also accepted when Sec-Fetch-Site says same-origin/same-site.
function hostBase(h) { return String(h || "").toLowerCase().replace(/^www\./, ""); }
function sameOrigin(request) {
  const sfs = (request.headers.get("sec-fetch-site") || "").toLowerCase();
  if (sfs === "cross-site") return false;
  const want = hostBase(new URL(request.url).host);
  const o = request.headers.get("origin");
  if (o && o !== "null") { try { return hostBase(new URL(o).host) === want; } catch { return false; } }
  if (o === "null") return sfs === "same-origin" || sfs === "same-site";
  const ref = request.headers.get("referer");
  if (ref) { try { return hostBase(new URL(ref).host) === want; } catch { return false; } }
  return true; // non-browser client with no origin info; other defenses (signed ts, rate limits) still apply
}
// Confirm links use a random token (only its hash is stored). Manage/unsubscribe links use a stable
// signed token "<id>.<hmac>" so links in older emails keep working for as long as the row exists.
async function subByHash(env, col, token) {
  if (!token || token.length < 20 || token.length > 80) return null;
  const h = await sha256hex(String(token));
  return await env.DB.prepare(`SELECT * FROM subscribers WHERE ${col}=?`).bind(h).first();
}
async function manageToken(env, id) {
  return id + "." + (await hmacHex(await getSalt(env), "mg|" + id)).slice(0, 32);
}
async function subByManage(env, token) {
  const m = /^(\d{1,12})\.([0-9a-f]{32})$/.exec(String(token || ""));
  if (!m) return null;
  const want = (await hmacHex(await getSalt(env), "mg|" + m[1])).slice(0, 32);
  let diff = 0; for (let i = 0; i < 32; i++) diff |= want.charCodeAt(i) ^ m[2].charCodeAt(i);
  if (diff) return null;
  return await env.DB.prepare("SELECT * FROM subscribers WHERE id=?").bind(parseInt(m[1], 10)).first();
}
function rowCriteria(r) {
  const j = (s) => { try { return JSON.parse(s || "[]"); } catch { return []; } };
  return { email: r.email, keywords: j(r.keywords), depts: j(r.depts), levels: j(r.levels), workplace: r.workplace, locations: j(r.locations), include_remote: r.include_remote };
}
async function sendOne(env, msg) {
  const s = getSender(env);
  const [r] = await s.sendMany([{ to: msg.to, subject: msg.subject, text: msg.text, html: msg.html, headers: msg.headers }]);
  if (r.ok) await addBudget(env, 1);
  return r.ok;
}

async function handleSubscribe(request, env) {
  if (!sameOrigin(request)) return simplePage("Request blocked", "That request did not come from this site.", "/alerts", 403);
  const f = await readForm(request);
  if (!f) return simplePage("Something went wrong", "We could not read that form. Please <a href=\"/alerts\">try again</a>.", "/alerts", 400);
  const showForm = async (error, status = 400) => htmlResp(page({ title: "Job alerts — Startup Jobs USA", path: "/alerts", body: formBody(env, { mode: "subscribe", v: { ...parseCriteria(f), email: String(f.email || "").slice(0, 254) }, ts: await makeTs(env), error }) }), status, NOINDEX);
  const generic = () => new Response(null, { status: 303, headers: { location: "/alerts/sent", "cache-control": "no-store" } });

  // Bot defenses: per-IP rate limit first, then honeypot and minimum fill time (silent for bots).
  const ck = await clientKey(env, request);
  const hourB = Math.floor(Date.now() / 3600000);
  if (!(await hit(env, `sub:ip:${ck}:${hourB}`, 6, 3700))) return simplePage("Too many requests", "Please wait a while and try again.", "/alerts", 429);
  if (String(f.website || "").trim() !== "") return generic();
  const salt = await getSalt(env);
  const [tsRaw, sig] = String(f.ts || "").split(".");
  const tsNum = parseInt(tsRaw, 10);
  if (!tsNum || !sig || (await hmacHex(salt, "ts|" + tsRaw)) !== sig) return await showForm("The form expired. Please try again.");
  const age = Date.now() - tsNum;
  if (age < 2500) return generic();
  if (age > 6 * 3600 * 1000) return await showForm("The form expired. Please try again.");

  const email = normEmail(f.email);
  if (!email) return await showForm("Please enter a valid email address.");
  if (!canSendReal(env)) return simplePage("Alerts are not open yet", "Job alerts are not available at the moment. Please check back soon.", "/alerts", 503);
  // Consent is implied by submitting the form (email + Create my alert). Record it.
  const consentAt = nowIso();
  const consentKind = "implied_submit";
  await ensureConsentCols(env);
  const signupSrc = cleanSignupSrc(f.src);

  const dayKey = new Date().toISOString().slice(0, 10);
  const emailKey = (await sha256hex(salt + "|em|" + email)).slice(0, 24);
  if (!(await hit(env, `sub:em:${emailKey}:${dayKey}`, 3, 90000))) return generic();
  if (!(await hit(env, `sub:day:${dayKey}`, parseInt(env.MAX_SIGNUPS_PER_DAY || "40", 10), 90000))) {
    return simplePage("Alerts are busy", "We have reached today's signup limit. Please try again tomorrow.", "/alerts", 429);
  }
  if ((await budgetLeft(env)) <= 0) return simplePage("Alerts are busy", "We have reached today's email limit. Please try again tomorrow.", "/alerts", 429);

  const c = parseCriteria(f);
  const existing = await env.DB.prepare("SELECT * FROM subscribers WHERE email=?").bind(email).first();
  const confirmTok = newToken();
  const confirmHash = await sha256hex(confirmTok);
  let msg;
  if (existing && existing.status === "active") {
    // Do not reveal that the address is subscribed; send a manage link to the owner instead.
    msg = renderManageEmail(env, await manageToken(env, existing.id));
  } else {
    let id;
    const vals = [JSON.stringify(c.keywords), JSON.stringify(c.depts), JSON.stringify(c.levels), c.workplace, JSON.stringify(c.locations), c.include_remote];
    if (existing) {
      await env.DB.prepare("UPDATE subscribers SET status='pending', keywords=?, depts=?, levels=?, workplace=?, locations=?, include_remote=?, confirm_hash=?, created_at=?, confirmed_at=NULL, unsub_at=NULL, last_feed_at=NULL, last_sent_at=NULL, last_sent_day=NULL, err_count=0, consent_at=?, consent_kind=?, signup_src=? WHERE id=?")
        .bind(...vals, confirmHash, nowIso(), consentAt, consentKind, signupSrc, existing.id).run();
      id = existing.id;
    } else {
      const r = await env.DB.prepare("INSERT INTO subscribers (email,status,keywords,depts,levels,workplace,locations,include_remote,confirm_hash,created_at,consent_at,consent_kind,signup_src) VALUES (?,'pending',?,?,?,?,?,?,?,?,?,?,?)")
        .bind(email, ...vals, confirmHash, nowIso(), consentAt, consentKind, signupSrc).run();
      id = r.meta.last_row_id;
    }
    msg = renderConfirmEmail(env, confirmTok, await manageToken(env, id));
  }
  const ok = await sendOne(env, { to: email, ...msg });
  if (!ok) console.log("alerts: confirmation send failed");
  return generic();
}

async function handleConfirm(request, env) {
  const t = new URL(request.url).searchParams.get("t") || "";
  const s = await subByHash(env, "confirm_hash", t);
  if (!s) return simplePage("Link not valid", "This confirmation link is not valid or has expired. You can <a href=\"/alerts\">sign up again</a>.", "/alerts/confirm", 404);
  if (s.status === "unsubscribed" || s.status === "bounced") return simplePage("Alert cancelled", "This alert was cancelled. You can <a href=\"/alerts\">create a new one</a>.", "/alerts/confirm", 410);
  if (s.status === "pending") {
    await env.DB.prepare("UPDATE subscribers SET status='active', confirmed_at=? WHERE id=? AND status='pending'").bind(nowIso(), s.id).run();
  }
  return simplePage("You are subscribed", "Your Startup Jobs USA job alert is on. You will get a daily digest on days when new jobs match. Every email has a one-click unsubscribe link.", "/alerts/confirm");
}

async function unsubscribe(env, s) {
  // Keep only what is needed to suppress future email.
  await env.DB.prepare("UPDATE subscribers SET status='unsubscribed', unsub_at=?, keywords='[]', depts='[]', levels='[]', locations='[]' WHERE id=?").bind(nowIso(), s.id).run();
  await env.DB.prepare("DELETE FROM sent WHERE sub_id=?").bind(s.id).run();
}

async function handleUnsubscribe(request, env) {
  const url = new URL(request.url);
  const oneClick = request.method === "POST" && url.searchParams.has("t"); // RFC 8058 mail-client POST
  let t = url.searchParams.get("t") || "";
  if (request.method === "POST" && !t) {
    if (!sameOrigin(request)) return simplePage("Request blocked", "That request did not come from this site.", "/alerts/manage", 403);
    const f = await readForm(request); t = String((f && f.t) || "");
  }
  const ck = await clientKey(env, request);
  if (!(await hit(env, `un:${ck}:${Math.floor(Date.now() / 3600000)}`, 60, 3700))) return simplePage("Too many requests", "Please wait a while and try again.", "/alerts/unsubscribe", 429);
  const s = await subByManage(env, t);
  if (!s) return oneClick ? new Response("invalid", { status: 404 }) : simplePage("Link not valid", "This unsubscribe link is not valid. If you still get emails from us, use the unsubscribe link in the newest one.", "/alerts/unsubscribe", 404);
  if (s.status !== "unsubscribed") await unsubscribe(env, s);
  if (oneClick) return new Response("unsubscribed", { status: 200 });
  return simplePage("You are unsubscribed", "You will not get any more job alert emails. If this was a mistake, you can <a href=\"/alerts\">sign up again</a> any time.", "/alerts/unsubscribe");
}

async function handleManage(request, env) {
  const t = new URL(request.url).searchParams.get("t") || "";
  const s = await subByManage(env, t);
  if (!s) return simplePage("Link not valid", "This link is not valid. Use the link in your latest Startup Jobs USA email, or <a href=\"/alerts\">create a new alert</a>.", "/alerts/manage", 404);
  if (s.status !== "active") return simplePage("No active alert", "This address has no active alert. You can <a href=\"/alerts\">create a new one</a>.", "/alerts/manage", 200);
  return htmlResp(page({ title: "Manage job alert — Startup Jobs USA", path: "/alerts/manage", body: formBody(env, { mode: "manage", v: rowCriteria(s), token: t }) }), 200, NOINDEX);
}

async function handleUpdate(request, env) {
  if (!sameOrigin(request)) return simplePage("Request blocked", "That request did not come from this site.", "/alerts/manage", 403);
  const f = await readForm(request);
  if (!f) return simplePage("Something went wrong", "Please go back and try again.", "/alerts/manage", 400);
  const ck = await clientKey(env, request);
  if (!(await hit(env, `mg:${ck}:${Math.floor(Date.now() / 3600000)}`, 30, 3700))) return simplePage("Too many requests", "Please wait a while and try again.", "/alerts/manage", 429);
  const t = String(f.t || "");
  const s = await subByManage(env, t);
  if (!s || s.status !== "active") return simplePage("Link not valid", "This link is not valid.", "/alerts/manage", 404);
  if (String(f.website || "").trim() !== "") return simplePage("Saved", "Your alert was updated.", "/alerts/manage");
  const c = parseCriteria(f);
  await env.DB.prepare("UPDATE subscribers SET keywords=?, depts=?, levels=?, workplace=?, locations=?, include_remote=?, last_feed_at=NULL WHERE id=?")
    .bind(JSON.stringify(c.keywords), JSON.stringify(c.depts), JSON.stringify(c.levels), c.workplace, JSON.stringify(c.locations), c.include_remote, s.id).run();
  return htmlResp(page({ title: "Manage job alert — Startup Jobs USA", path: "/alerts/manage", body: formBody(env, { mode: "manage", v: { ...c, email: s.email }, token: t, notice: "Saved. Your next digest will use these settings." }) }), 200, NOINDEX);
}

async function handleDelete(request, env) {
  if (!sameOrigin(request)) return simplePage("Request blocked", "That request did not come from this site.", "/alerts/manage", 403);
  const f = await readForm(request);
  const s = await subByManage(env, String((f && f.t) || ""));
  if (!s) return simplePage("Link not valid", "This link is not valid.", "/alerts/manage", 404);
  await env.DB.batch([env.DB.prepare("DELETE FROM sent WHERE sub_id=?").bind(s.id), env.DB.prepare("DELETE FROM subscribers WHERE id=?").bind(s.id)]);
  return simplePage("Your data is deleted", "Your alert and your email address were deleted from Startup Jobs USA.", "/alerts/manage");
}

async function makeTs(env) {
  const tsRaw = String(Date.now());
  return tsRaw + "." + (await hmacHex(await getSalt(env), "ts|" + tsRaw));
}
async function handleForm(request, env) {
  // Optional prefill from hub-page CTAs: ?dept=Engineering&loc=Austin&remote=1&kw=counsel
  const q = new URL(request.url).searchParams;
  let v;
  if (q.has("dept") || q.has("loc") || q.has("remote") || q.has("kw")) {
    const clean = (x, n) => String(x || "").replace(/[<>"]/g, "").slice(0, n);
    const dept = DEPTS.includes(q.get("dept")) ? [q.get("dept")] : [];
    const locs = clean(q.get("loc"), 80).split(",").map((t) => t.trim()).filter(Boolean).slice(0, 3);
    const kws = clean(q.get("kw"), 120).split(",").map((t) => t.trim()).filter(Boolean).slice(0, 6);
    const remote = q.get("remote") === "1";
    v = { keywords: kws, depts: dept, levels: [], workplace: remote && !locs.length ? "Remote" : "any", locations: locs, include_remote: remote ? 1 : 0 };
    if (v.workplace !== "any" && !WORKPLACES.includes(v.workplace)) v.workplace = "any";
  }
  return htmlResp(page({ title: "Job alerts by email — Startup Jobs USA", path: "/alerts", index: true, body: formBody(env, { mode: "subscribe", ts: await makeTs(env), v }) }), 200, { "cache-control": "no-store" });
}

function cleanSignupSrc(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9_.:/-]/g, "").slice(0, 80);
}
async function ensureConsentCols(env) {
  if (ensureConsentCols.done) return;
  try { await env.DB.prepare("ALTER TABLE subscribers ADD COLUMN consent_at TEXT").run(); } catch (e) { /* already present */ }
  try { await env.DB.prepare("ALTER TABLE subscribers ADD COLUMN consent_kind TEXT").run(); } catch (e) { /* already present */ }
  try { await env.DB.prepare("ALTER TABLE subscribers ADD COLUMN signup_src TEXT").run(); } catch (e) { /* already present */ }
  ensureConsentCols.done = true;
}

export async function handleAlerts(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (!(path === "/alerts" || path.startsWith("/alerts/") || path.startsWith("/api/alerts/"))) return null;
  if (!enabled(env)) return null; // falls through to the normal 404 (form is held back)
  await ensureConsentCols(env);
  const m = request.method;
  try {
    if (m === "GET" || m === "HEAD") {
      if (path === "/alerts") return await handleForm(request, env);
      if (path === "/alerts/sent") return simplePage("Check your email", "If that address can receive mail, a confirmation link is on its way. Your alert starts only after you click it. It can take a few minutes; check spam too.", "/alerts/sent");
      if (path === "/alerts/confirm") return await handleConfirm(request, env);
      if (path === "/alerts/unsubscribe") return await handleUnsubscribe(request, env);
      if (path === "/alerts/manage") return await handleManage(request, env);
    } else if (m === "POST") {
      if (path === "/api/alerts/subscribe") return await handleSubscribe(request, env);
      if (path === "/alerts/unsubscribe" || path === "/api/alerts/unsubscribe") return await handleUnsubscribe(request, env);
      if (path === "/api/alerts/update") return await handleUpdate(request, env);
      if (path === "/api/alerts/delete") return await handleDelete(request, env);
    }
  } catch (e) {
    console.log("alerts: handler error " + String((e && e.message) || e).slice(0, 80).replace(/[^\w :.-]/g, ""));
    return simplePage("Something went wrong", "Please try again in a few minutes.", "/alerts", 500);
  }
  return new Response("Not found", { status: 404 });
}

// Adds a "Job alerts" nav link to the static homepage when alerts are live.
export function injectHomeLink(response) {
  return new HTMLRewriter()
    .on("nav.nav-links", { element(el) { el.append('<a href="/alerts">Job alerts</a>', { html: true }); } })
    .transform(response);
}

// ---------------------------------------------------------------- cron: match + queue + send
async function cleanup(env) {
  const today = new Date().toISOString().slice(0, 10);
  const done = await env.DB.prepare("SELECT v FROM meta WHERE k='cleanup'").first();
  if (done && done.v === today) return;
  const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM subscribers WHERE status='pending' AND created_at < ?").bind(day(PENDING_TTL_DAYS)),
    env.DB.prepare("DELETE FROM sent WHERE sent_at < ?").bind(day(10)),
    env.DB.prepare("DELETE FROM rl WHERE exp < ?").bind(Math.floor(Date.now() / 1000) - 3600),
    env.DB.prepare("DELETE FROM dry_emails WHERE created_at < ?").bind(day(3)),
    env.DB.prepare("DELETE FROM meta WHERE k LIKE 'sent:%' AND k < ?").bind("sent:" + day(5).slice(0, 10)),
    env.DB.prepare("INSERT INTO meta (k,v) VALUES ('cleanup', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(today),
  ]);
}

export async function runAlerts(env, opts = {}) {
  if (!enabled(env)) return { skipped: "disabled" };
  await cleanup(env);
  if (!canSendReal(env)) return { skipped: "no-postal-address" };
  if (!opts.ignoreHour && hourEt() < SEND_AFTER_HOUR_ET) return { skipped: "before-send-hour" };
  const feed = await env.BOARD.get("alertfeed", "json");
  if (!feed || !feed.generatedAt || !Array.isArray(feed.jobs)) return { skipped: "no-feed" };
  const today = dayEt();
  const due = (await env.DB.prepare(
    "SELECT * FROM subscribers WHERE status='active' AND (last_feed_at IS NULL OR last_feed_at < ?) AND (last_sent_day IS NULL OR last_sent_day != ?) ORDER BY COALESCE(last_sent_at,'') ASC LIMIT ?"
  ).bind(feed.generatedAt, today, TICK_BATCH).all()).results || [];
  if (!due.length) return { due: 0 };

  const sentRows = await env.DB.batch(due.map((s) => env.DB.prepare("SELECT job_id FROM sent WHERE sub_id=?").bind(s.id)));
  let budget = await budgetLeft(env, CONFIRM_RESERVE);
  const outbound = []; // { sub, msg, matches }
  const noMatch = [];
  for (let i = 0; i < due.length; i++) {
    const s = due[i];
    const sentIds = new Set((sentRows[i].results || []).map((r) => r.job_id));
    const matches = matchJobs(rowCriteria(s), feed.jobs, { sinceIso: s.confirmed_at, sentIds });
    if (!matches.length) { noMatch.push(s); continue; }
    if (outbound.length >= budget) continue; // out of daily budget: retry next run / tomorrow
    outbound.push({ sub: s, matches });
  }
  const stmts = [];
  for (const o of outbound) {
    o.msg = { to: o.sub.email, ...renderDigest(env, await manageToken(env, o.sub.id), rowCriteria(o.sub), o.matches) };
  }
  let sentCount = 0, failed = 0;
  if (outbound.length) {
    const results = await getSender(env).sendMany(outbound.map((o) => o.msg));
    const ts = nowIso();
    results.forEach((r, i) => {
      const o = outbound[i];
      if (r.ok) {
        sentCount++;
        for (const j of o.matches) stmts.push(env.DB.prepare("INSERT OR IGNORE INTO sent (sub_id,job_id,sent_at) VALUES (?,?,?)").bind(o.sub.id, j.id, ts));
        stmts.push(env.DB.prepare("UPDATE subscribers SET last_feed_at=?, last_sent_at=?, last_sent_day=?, err_count=0 WHERE id=?").bind(feed.generatedAt, ts, today, o.sub.id));
      } else {
        failed++;
        stmts.push(env.DB.prepare("UPDATE subscribers SET err_count=err_count+1, status=CASE WHEN err_count+1>=5 THEN 'bounced' ELSE status END WHERE id=?").bind(o.sub.id));
      }
    });
    await addBudget(env, sentCount);
  }
  for (const s of noMatch) stmts.push(env.DB.prepare("UPDATE subscribers SET last_feed_at=? WHERE id=?").bind(feed.generatedAt, s.id));
  for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90));
  return { due: due.length, sent: sentCount, failed, noMatch: noMatch.length, deferred: due.length - outbound.length - noMatch.length };
}

// Used by the referral layer (src/referral.js): who is behind this confirm or manage link? Read-only.
export async function rfSubscriberFor(env, kind, token) {
  try {
    if (!env.DB) return null;
    const s = kind === "confirm" ? await subByHash(env, "confirm_hash", String(token || "")) : await subByManage(env, String(token || ""));
    if (!s) return null;
    return { email: s.email, status: s.status, manage: await manageToken(env, s.id) };
  } catch (e) { return null; }
}
