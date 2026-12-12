// GENERATED from /workspace/referral-test (referral-core.js + mksju.py). Startup Jobs USA copy: sign-up = job-alert form, first use = confirming the email. Do not edit here; run /workspace/referral-test/mksju.py.
import { rfSubscriberFor } from "./alerts.js";
// ===== Referral test (Dec 6, 2026) =====
var RF_VERSION = "rf-1206-v4";
// Rewards switch (Dec 8, 2026): hides the "Give $5, get $5" share-reward card, the sign-up reward banner and the card on
// the sign-up success page, and turns off POST /signup/rf/share (post-link claim) and POST /signup/rf/paypal (payout email).
// Default is HIDDEN. To show rewards again on a site: set the Worker variable REWARDS_OFF = "false" for that Worker and redeploy
// (or change it in the Cloudflare dashboard). Code and stored referral/payout data are untouched; admin pages keep working.
function rfRewardsOff(env) { return String((env && env.REWARDS_OFF) ?? "true").trim().toLowerCase() !== "false"; }
function rfRewardsPaused(req) {
  const h = { "cache-control": "no-store", "x-robots-tag": "noindex" };
  if (/json/.test(req.headers.get("accept") || "")) return rfJson({ ok: false, error: "Rewards are paused." }, 410, h);
  return new Response("Rewards are paused.", { status: 410, headers: { "content-type": "text/plain; charset=utf-8", ...h } });
}
// Shared across 7 Workers. Storage: one D1 database "saas-referrals" bound as REFDB. Global ledger enforces the $2,500 budget.
// Money never moves here: every reward is a ledger row that Daniel approves and pays by hand. No emails are sent.
var RF_BUDGET_CENTS = 250000, RF_REFEREE_CENTS = 500, RF_REFERRER_CENTS = 500, RF_PER_REFERRER = 25, RF_SOCIAL_CENTS = 100, RF_SOCIAL_MAX = 5;
var RF_OWNER_DOMAINS = /@(drvstaffing\.com|drv-staffing\.com|drvlegalstaffing\.com|drvheadhunters\.com|drvlegalrecruiters\.com|danielvahab\.com|daniel-vahab\.com)$/i;
var RF_OWNER_EMAILS = new Set(["danvahab@gmail.com", "recruitingforlawfirms@gmail.com", "handymanportsaintlucie@gmail.com", "danielvahab@gmail.com"]);
function rfIsOwner(e) { e = String(e || "").toLowerCase(); return RF_OWNER_DOMAINS.test(e) || RF_OWNER_EMAILS.has(rfNorm(e)); } // Daniel's own links: the new user still gets $5, no referrer reward
var RF_OFFERS = { offer1: 100, offer5: 500 }; // test arms with no referrer: the new user alone earns $1 or $5
var RF_SOCIAL_HOSTS = /^(?:(?:www\.|[a-z]{2}\.|m\.|mobile\.)?linkedin\.com|(?:www\.|mobile\.)?x\.com|(?:www\.|mobile\.)?twitter\.com|(?:www\.|m\.|web\.|mbasic\.)?facebook\.com|(?:www\.|m\.)?fb\.com)$/i;
var RF_DISPOSABLE = new Set("mailinator.com guerrillamail.com guerrillamail.net guerrillamail.org sharklasers.com grr.la guerrillamailblock.com pokemail.net spam4.me 10minutemail.com 10minutemail.net 20minutemail.com tempmail.com temp-mail.org temp-mail.io tempmail.net tempmailo.com tempr.email tempail.com throwawaymail.com yopmail.com yopmail.net yopmail.fr trashmail.com trashmail.de trashmail.net getnada.com nada.email dispostable.com maildrop.cc mailnesia.com mintemail.com mohmal.com fakeinbox.com emailondeck.com mailcatch.com moakt.com burnermail.io spamgourmet.com mytemp.email tmpmail.org tmpmail.net discard.email dropmail.me 33mail.com getairmail.com inboxkitten.com mail.tm mailpoof.com emailfake.com fakemail.net tempinbox.com spambox.us trbvm.com byom.de mvrht.net mailsac.com anonaddy.me 1secmail.com 1secmail.net 1secmail.org esiix.com wwjmp.com xojxe.com yoggm.com linshiyouxiang.net mailto.plus fexpost.com fexbox.org rover.info chitthi.in harakirimail.com mailbox.in.ua tempmailaddress.com".split(" "));
var rfNow = () => new Date().toISOString();
var rfEsc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
var rfJson = (o, s = 200, h = {}) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...h } });
var RF_EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
var RF_CODE_RE = /^[a-z2-9]{8}$/;
function rfCode() { const A = "abcdefghjkmnpqrstuvwxyz23456789", b = crypto.getRandomValues(new Uint8Array(8)); let s = ""; for (const x of b) s += A[x % A.length]; return s; }
function rfId() { return [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join(""); }
async function rfHash(s) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("rf-salt-1206|" + s)); return [...new Uint8Array(d)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join(""); }
function rfNorm(e) { e = String(e || "").trim().toLowerCase(); const [u, d] = e.split("@"); if (!d) return e; let x = u.split("+")[0]; if (d === "gmail.com" || d === "googlemail.com") return x.replace(/\./g, "") + "@gmail.com"; return x + "@" + d; }
function rfCookie(req, n) { const m = new RegExp("(?:^|;\\s*)" + n + "=([^;]+)").exec(req.headers.get("cookie") || ""); return m ? decodeURIComponent(m[1]) : null; }
function rfSafeEq(a, b) { a = String(a || ""); b = String(b || ""); if (!a || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
function rfAdminOk(req, tok) { const h = req.headers.get("authorization") || ""; const t = h.startsWith("Bearer ") ? h.slice(7) : req.headers.get("x-admin-token") || ""; return !!tok && rfSafeEq(t.trim(), String(tok).trim()); }
function rfMoney(c) { c = Number(c || 0); return "$" + (c % 100 ? (c / 100).toFixed(2) : String(c / 100)); }
var rfReady = null;
function rfEnsure(db) {
  return (rfReady ||= db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS rf_signups (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, email TEXT NOT NULL, email_norm TEXT, source TEXT NOT NULL, ref_code TEXT, uid TEXT, ip_hash TEXT, device TEXT, created_at TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0, UNIQUE(site,email))"),
    db.prepare("CREATE TABLE IF NOT EXISTS rf_codes (code TEXT PRIMARY KEY, site TEXT NOT NULL, email TEXT NOT NULL, created_at TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0, UNIQUE(site,email))"),
    db.prepare("CREATE TABLE IF NOT EXISTS rf_referrals (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, code TEXT NOT NULL, referrer_email TEXT NOT NULL, referrer_norm TEXT, referee_email TEXT NOT NULL, referee_norm TEXT, status TEXT NOT NULL, reason TEXT, ip_hash TEXT, device TEXT, evidence TEXT, created_at TEXT NOT NULL, used_at TEXT, eligible_at TEXT, test INTEGER NOT NULL DEFAULT 0, UNIQUE(site,referee_email))"),
    db.prepare("CREATE TABLE IF NOT EXISTS rf_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, source TEXT NOT NULL, site TEXT NOT NULL, referral_id INTEGER, payee_email TEXT NOT NULL, payee_norm TEXT, amount_cents INTEGER NOT NULL, status TEXT NOT NULL, detail TEXT, note TEXT, created_at TEXT NOT NULL, updated_at TEXT, test INTEGER NOT NULL DEFAULT 0)"),
    db.prepare("CREATE TABLE IF NOT EXISTS rf_settings (k TEXT PRIMARY KEY, v TEXT)"),
    db.prepare("CREATE TABLE IF NOT EXISTS rf_payees (email_norm TEXT PRIMARY KEY, paypal_email TEXT NOT NULL, updated_at TEXT)"),
    db.prepare("CREATE TABLE IF NOT EXISTS rf_payouts (id INTEGER PRIMARY KEY AUTOINCREMENT, ledger_id INTEGER NOT NULL, attempt INTEGER NOT NULL, sender_batch_id TEXT NOT NULL UNIQUE, batch_id TEXT, item_id TEXT, status TEXT NOT NULL, error TEXT, amount_cents INTEGER NOT NULL, receiver TEXT NOT NULL, env TEXT, day TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0, created_at TEXT, updated_at TEXT)"),
    db.prepare("CREATE INDEX IF NOT EXISTS rf_pay_ledger ON rf_payouts(ledger_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS rf_ref_status ON rf_referrals(site,status)"),
    db.prepare("CREATE INDEX IF NOT EXISTS rf_led_status ON rf_ledger(test,status)"),
  ]).then(async () => { try { await db.prepare("ALTER TABLE rf_ledger ADD COLUMN paypal_email TEXT").run(); } catch {} }).catch((e) => { rfReady = null; throw e; }));
}
var RF_COMMITTED = "(SELECT COALESCE(SUM(amount_cents),0) FROM rf_ledger WHERE test=?1 AND status IN ('pending','approved','paid'))";
async function rfState(db, test = 0, budget = RF_BUDGET_CENTS) {
  await rfEnsure(db);
  const r = await db.prepare(`SELECT ${RF_COMMITTED} c, (SELECT COUNT(*) FROM rf_ledger WHERE test=?1 AND kind='social_share' AND status IN ('pending','approved','paid')) s, (SELECT v FROM rf_settings WHERE k='paused') p, (SELECT v FROM rf_settings WHERE k='payout_method') m`).bind(test).first();
  const committed = Number(r.c || 0), paused = r.p === "1";
  return { committed, budget, remaining: budget - committed, social_count: Number(r.s || 0), paused, payout_method: r.m || "",
    referral_open: !paused && committed + RF_REFEREE_CENTS + RF_REFERRER_CENTS <= budget,
    social_open: !paused && Number(r.s || 0) < RF_SOCIAL_MAX && committed + RF_SOCIAL_CENTS <= budget };
}
function rfGa(req, ctx, cfg, name, params) {
  try {
    if (!cfg.gaId || !ctx || !ctx.waitUntil) return;
    const ua = req.headers.get("user-agent") || ""; if (!ua || /bot|crawl|spider|headless|curl|python|wget|grok-bot/i.test(ua)) return;
    const ck = req.headers.get("cookie") || "";
    const c = /(?:^|; )_ga=GA\d\.\d\.(\d+\.\d+)/.exec(ck), s = new RegExp("(?:^|; )_ga_" + cfg.gaId.slice(2) + "=GS\\d\\.\\d\\.s(\\d+)").exec(ck);
    const now = Math.floor(Date.now() / 1000), cid = c ? c[1] : Math.floor(Math.random() * 2147483647) + "." + now;
    const q = ["v=2", "tid=" + cfg.gaId, "cid=" + cid, "sid=" + (s ? s[1] : now), "sct=1", "seg=1", "en=" + name, "_et=100", "ep.site=" + cfg.gaSite, "ep.source_type=server", "dl=" + encodeURIComponent(new URL(req.url).origin + "/signup")];
    for (const k in params || {}) q.push("ep." + k + "=" + encodeURIComponent(String(params[k]).slice(0, 100)));
    ctx.waitUntil(fetch("https://www.google-analytics.com/g/collect?" + q.join("&"), { method: "POST", headers: { "user-agent": ua } }).catch(() => {}));
  } catch {}
}
async function rfCodeFor(db, site, email, test = 0) {
  await rfEnsure(db);
  const ex = await db.prepare("SELECT code FROM rf_codes WHERE site=? AND email=?").bind(site, email).first();
  if (ex) return ex.code;
  for (let i = 0; i < 5; i++) { const code = rfCode(); const r = await db.prepare("INSERT OR IGNORE INTO rf_codes (code,site,email,created_at,test) VALUES (?,?,?,?,?)").bind(code, site, email, rfNow(), test).run(); if (r.meta && r.meta.changes) return code; const again = await db.prepare("SELECT code FROM rf_codes WHERE site=? AND email=?").bind(site, email).first(); if (again) return again.code; }
  return null;
}
async function rfLookupCode(db, site, code) { if (!RF_CODE_RE.test(String(code || ""))) return null; await rfEnsure(db); return (await db.prepare("SELECT * FROM rf_codes WHERE code=? AND site=?").bind(code, site).first()) || null; }
// Record a completed sign-up and, for a referral, run the fraud checks and create the referral (no money is reserved until first use).
async function rfRecordSignup(env, req, ctx, cfg, { email, source, refCode, test, device, uid }) {
  const db = env.REFDB; await rfEnsure(db);
  email = String(email || "").trim().toLowerCase(); if (!email) return null;
  const ip = req.headers.get("cf-connecting-ip") || "0", ipHash = await rfHash(ip), norm = rfNorm(email);
  let refRow = null;
  if (source === "referral" && RF_OFFERS[refCode]) { source = refCode; refRow = { code: refCode, email: "" }; }
  else if (source === "referral") { refRow = await rfLookupCode(db, cfg.site, refCode); if (!refRow) source = "organic"; }
  await db.prepare("INSERT OR IGNORE INTO rf_signups (site,email,email_norm,source,ref_code,uid,ip_hash,device,created_at,test) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(cfg.site, email, norm, source, refRow ? refRow.code : null, uid || null, ipHash, device || null, rfNow(), test ? 1 : 0).run();
  rfGa(req, ctx, cfg, "sign_up", { method: "email", signup_source: source });
  if (source !== "referral" && !RF_OFFERS[source]) return { source };
  const isOffer = !!RF_OFFERS[source];
  const st = await rfState(db, test ? 1 : 0, test && test.budget ? test.budget : RF_BUDGET_CENTS);
  let status = "awaiting_use", reason = null;
  const dom = norm.split("@")[1] || "";
  const refSignup = isOffer ? null : await db.prepare("SELECT ip_hash, device FROM rf_signups WHERE site=? AND email=?").bind(cfg.site, refRow.email).first();
  if (!st.referral_open) { status = "closed"; reason = "budget reached or program paused"; }
  else if (!isOffer && norm === rfNorm(refRow.email)) { status = "rejected"; reason = "self-referral (same email)"; }
  else if (RF_DISPOSABLE.has(dom)) { status = "rejected"; reason = "disposable email domain"; }
  else if (!test && refSignup && (refSignup.ip_hash === ipHash || (device && refSignup.device === device))) { status = "rejected"; reason = "self-referral (same network or device as referrer)"; }
  else if (await db.prepare("SELECT 1 FROM rf_referrals WHERE referee_norm=? AND test=? LIMIT 1").bind(norm, test ? 1 : 0).first()) { status = "rejected"; reason = "duplicate email (already referred)"; }
  else if (!test && await db.prepare("SELECT 1 FROM rf_referrals WHERE ip_hash=? AND test=0 LIMIT 1").bind(ipHash).first()) { status = "rejected"; reason = "duplicate network (IP already used for a referral)"; }
  else if (!test && device && await db.prepare("SELECT 1 FROM rf_referrals WHERE device=? AND test=0 LIMIT 1").bind(device).first()) { status = "rejected"; reason = "duplicate device"; }
  else if (!isOffer && !rfIsOwner(refRow.email) && (await db.prepare("SELECT COUNT(*) n FROM rf_referrals WHERE referrer_norm=? AND test=? AND status IN ('eligible')").bind(rfNorm(refRow.email), test ? 1 : 0).first()).n >= (test && test.perRef ? test.perRef : RF_PER_REFERRER)) { status = "closed"; reason = "referrer reached 25 paid referrals"; }
  await db.prepare("INSERT OR IGNORE INTO rf_referrals (site,code,referrer_email,referrer_norm,referee_email,referee_norm,status,reason,ip_hash,device,created_at,test) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").bind(cfg.site, refRow.code, refRow.email, isOffer ? "" : rfNorm(refRow.email), email, norm, status, reason, ipHash, device || null, rfNow(), test ? 1 : 0).run();
  if (status === "awaiting_use") rfGa(req, ctx, cfg, "referral_signup", { signup_source: source });
  return { source, status, reason };
}
// First real use by a referred user: reserve $15 atomically against the $2,500 budget and the referrer's 25 cap, in one transaction.
async function rfMarkUsed(env, req, ctx, cfg, email, evidence, test) {
  // Rewards paused: no new reward rows (first use of a referred or offer sign-up) while REWARDS_OFF is on (Dec 8, 2026). The referral stays "awaiting_use", so it can be credited later if rewards return.
  if (rfRewardsOff(env)) return null;
  const db = env.REFDB; await rfEnsure(db); email = String(email || "").toLowerCase();
  const r = await db.prepare("SELECT * FROM rf_referrals WHERE site=? AND referee_email=? AND status='awaiting_use'").bind(cfg.site, email).first();
  if (!r) return null;
  const budget = r.test && test && test.budget ? test.budget : RF_BUDGET_CENTS, perRef = r.test && test && test.perRef ? test.perRef : RF_PER_REFERRER, now = rfNow();
  const owner = !RF_OFFERS[r.code] && rfIsOwner(r.referrer_email);
  const offerAmt = RF_OFFERS[r.code] || (owner ? RF_REFEREE_CENTS : 0);
  const ins = offerAmt ? db.prepare(`INSERT INTO rf_ledger (kind,source,site,referral_id,payee_email,payee_norm,amount_cents,status,created_at,test,paypal_email)
      SELECT CASE WHEN r.code LIKE 'offer%' THEN 'offer_new_user' ELSE 'referral_referee' END,CASE WHEN r.code LIKE 'offer%' THEN r.code ELSE 'referral' END,r.site,r.id,r.referee_email,r.referee_norm,${"?6"},'pending',?2,r.test,(SELECT paypal_email FROM rf_payees WHERE email_norm=r.referee_norm) FROM rf_referrals r
      WHERE r.id=?3 AND r.status='awaiting_use'
        AND (SELECT COALESCE(SUM(amount_cents),0) FROM rf_ledger WHERE test=?1 AND status IN ('pending','approved','paid')) + ?6 <= ?4
        AND ?5 >= 0 AND (SELECT v FROM rf_settings WHERE k='paused') IS NOT '1'`).bind(r.test, now, r.id, budget, perRef, offerAmt) : null;
  await db.batch([
    ins || db.prepare(`INSERT INTO rf_ledger (kind,source,site,referral_id,payee_email,payee_norm,amount_cents,status,created_at,test,paypal_email)
      SELECT k.kind,'referral',r.site,r.id,CASE k.kind WHEN 'referral_referee' THEN r.referee_email ELSE r.referrer_email END,CASE k.kind WHEN 'referral_referee' THEN r.referee_norm ELSE r.referrer_norm END,k.amt,'pending',?2,r.test,(SELECT paypal_email FROM rf_payees WHERE email_norm=CASE k.kind WHEN 'referral_referee' THEN r.referee_norm ELSE r.referrer_norm END)
      FROM rf_referrals r CROSS JOIN (SELECT 'referral_referee' kind, ${RF_REFEREE_CENTS} amt UNION ALL SELECT 'referral_referrer', ${RF_REFERRER_CENTS}) k
      WHERE r.id=?3 AND r.status='awaiting_use'
        AND (SELECT COALESCE(SUM(amount_cents),0) FROM rf_ledger WHERE test=?1 AND status IN ('pending','approved','paid')) + ${RF_REFEREE_CENTS + RF_REFERRER_CENTS} <= ?4
        AND (SELECT COUNT(*) FROM rf_referrals x WHERE x.referrer_norm=r.referrer_norm AND x.code NOT LIKE 'offer%' AND x.test=r.test AND x.status='eligible') < ?5
        AND (SELECT v FROM rf_settings WHERE k='paused') IS NOT '1'`).bind(r.test, now, r.id, budget, perRef),
    db.prepare("UPDATE rf_referrals SET used_at=?1, evidence=?2, status=CASE WHEN EXISTS(SELECT 1 FROM rf_ledger WHERE referral_id=?3) THEN 'eligible' ELSE 'closed' END, reason=CASE WHEN EXISTS(SELECT 1 FROM rf_ledger WHERE referral_id=?3) THEN NULL ELSE 'budget or per-referrer cap reached before first use' END, eligible_at=CASE WHEN EXISTS(SELECT 1 FROM rf_ledger WHERE referral_id=?3) THEN ?1 ELSE NULL END WHERE id=?3 AND status='awaiting_use'").bind(now, String(evidence || "").slice(0, 120), r.id),
  ]);
  const after = await db.prepare("SELECT status FROM rf_referrals WHERE id=?").bind(r.id).first();
  if (after && after.status === "eligible" && req) rfGa(req, ctx, cfg, "referral_eligible", { signup_source: RF_OFFERS[r.code] ? r.code : "referral" });
  return after && after.status;
}
async function rfSubmitShare(env, req, ctx, cfg, email, postUrl, test) {
  // Rewards paused: no new reward rows (post-link share reward) while REWARDS_OFF is on (Dec 8, 2026).
  if (rfRewardsOff(env)) return { ok: false, error: "Rewards are paused." };
  const db = env.REFDB; await rfEnsure(db);
  let u; try { u = new URL(String(postUrl || "").trim()); } catch { return { ok: false, error: "Paste the full link to your post (starting with https://)." }; }
  if (u.protocol !== "https:" || !RF_SOCIAL_HOSTS.test(u.hostname) || u.pathname.length < 2) return { ok: false, error: "Only public posts on LinkedIn, X (Twitter) or Facebook count. Paste the link to the post itself." };
  const norm = rfNorm(email), budget = test && test.budget ? test.budget : RF_BUDGET_CENTS, max = test && test.socialMax ? test.socialMax : RF_SOCIAL_MAX, t = test ? 1 : 0;
  if (await db.prepare("SELECT 1 FROM rf_ledger WHERE kind='social_share' AND payee_norm=? AND test=? AND status!='rejected'").bind(norm, t).first()) return { ok: false, error: "You already sent a post link. One share reward per person." };
  const r = await db.prepare(`INSERT INTO rf_ledger (kind,source,site,payee_email,payee_norm,amount_cents,status,detail,created_at,test,paypal_email)
    SELECT 'social_share','social_share',?2,?3,?4,${RF_SOCIAL_CENTS},'pending',?5,?6,?1,(SELECT paypal_email FROM rf_payees WHERE email_norm=?4)
    WHERE (SELECT COUNT(*) FROM rf_ledger WHERE test=?1 AND kind='social_share' AND status IN ('pending','approved','paid')) < ?7
      AND (SELECT COALESCE(SUM(amount_cents),0) FROM rf_ledger WHERE test=?1 AND status IN ('pending','approved','paid')) + ${RF_SOCIAL_CENTS} <= ?8
      AND NOT EXISTS (SELECT 1 FROM rf_ledger WHERE kind='social_share' AND payee_norm=?4 AND test=?1 AND status!='rejected')
      AND (SELECT v FROM rf_settings WHERE k='paused') IS NOT '1'`).bind(t, cfg.site, email, norm, u.toString().slice(0, 500), rfNow(), max, budget).run();
  if (!(r.meta && r.meta.changes)) return { ok: false, error: "Sorry, the share reward is full (it was limited to the first 5 people)." };
  rfGa(req, ctx, cfg, "social_share_submitted", { network: /linkedin/.test(u.hostname) ? "linkedin" : /facebook|fb\.com/.test(u.hostname) ? "facebook" : "x" });
  return { ok: true };
}


async function rfSavePaypal(db, accountEmail, paypal) {
  paypal = String(paypal || "").trim().toLowerCase();
  if (!RF_EMAIL_RE.test(paypal)) return { ok: false, error: rfW("Enter a valid PayPal email address.", "Enter a valid email address.") };
  const norm = rfNorm(accountEmail), now = rfNow();
  await rfEnsure(db);
  await db.batch([
    db.prepare("INSERT INTO rf_payees (email_norm,paypal_email,updated_at) VALUES (?,?,?) ON CONFLICT(email_norm) DO UPDATE SET paypal_email=excluded.paypal_email, updated_at=excluded.updated_at").bind(norm, paypal, now),
    db.prepare("UPDATE rf_ledger SET paypal_email=? WHERE payee_norm=?").bind(paypal, norm),
  ]);
  return { ok: true };
}
async function rfCardData(env, cfg, email, origin) {
  const db = env.REFDB, st = await rfState(db), code = await rfCodeFor(db, cfg.site, email);
  const refs = (await db.prepare("SELECT status FROM rf_referrals WHERE code=? AND test=0").bind(code).all()).results || [];
  const led = (await db.prepare("SELECT kind,amount_cents,status FROM rf_ledger WHERE payee_norm=? AND test=0 AND status!='rejected'").bind(rfNorm(email)).all()).results || [];
  const owed = led.filter((x) => x.status !== "paid").reduce((a, x) => a + x.amount_cents, 0), paid = led.filter((x) => x.status === "paid").reduce((a, x) => a + x.amount_cents, 0);
  const waiting = refs.filter((x) => x.status === "awaiting_use").length, eligible = refs.filter((x) => x.status === "eligible").length;
  const shared = led.some((x) => x.kind === "social_share");
  const pay = await db.prepare("SELECT paypal_email FROM rf_payees WHERE email_norm=?").bind(rfNorm(email)).first();
  return { owner: rfIsOwner(email), code, link: origin + (cfg.signupPath || "/signup") + "?ref=" + code, owed_cents: owed, paid_cents: paid, waiting, eligible, at_max: eligible >= RF_PER_REFERRER, shared, paypal_email: (pay && pay.paypal_email) || "", state: st };
}
function rfShareLine(cfg) { return cfg.shareLine || ("I use " + cfg.brand + ". Free to sign up, no card needed:"); }
function rfSharePost(cfg, link) { return rfShareLine(cfg) + " " + link; }
function rfAllowSelfScript(h) {
  const csp = h.get("content-security-policy"); if (!csp) return;
  if (/script-src/.test(csp)) { if (!/script-src[^;]*'self'/.test(csp)) h.set("content-security-policy", csp.replace(/script-src/, "script-src 'self'")); }
  else h.set("content-security-policy", csp.replace("default-src 'none';", "default-src 'none'; script-src 'self';"));
}
function rfCardScript() { return '<script src="/signup/rf/card-ui.js" defer></script>'; }
var RF_CARD_UI_JS = `(function(){var KEY='rf-card-dismissed';
function card(){return document.getElementById('rf-card')}
function apply(){var c=card(); if(!c) return; var on=true; try{on=localStorage.getItem(KEY)!=='1'}catch(e){} c.setAttribute('data-open', on?'1':'0');}
function copy(text,btn,ok){var old=btn&&btn.textContent; function done(){if(!btn)return; btn.textContent=ok||'Copied!'; setTimeout(function(){btn.textContent=old},2000)} function fb(){var inp=document.getElementById('rf-link'); var t=inp; var made=false; if(!t){t=document.createElement('textarea'); t.value=text; t.setAttribute('readonly',''); t.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.01'; document.body.appendChild(t); made=true;} else {t.removeAttribute('readonly'); t.value=text} t.focus(); t.select(); try{t.setSelectionRange(0,(t.value||text).length)}catch(e){} try{document.execCommand('copy'); done()}catch(e){} if(made) document.body.removeChild(t); else t.setAttribute('readonly','')}
if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done,fb); else fb()}
document.addEventListener('click',function(e){var t=e.target&&e.target.closest&&e.target.closest('[data-rf]'); if(!t)return; var c=card(); if(!c)return; var act=t.getAttribute('data-rf'), link=c.getAttribute('data-link')||'', post=c.getAttribute('data-post')||'';
if(act==='copy-link'){e.preventDefault(); var inp=document.getElementById('rf-link'); if(inp){inp.removeAttribute('readonly'); inp.focus(); inp.select(); try{inp.setSelectionRange(0,inp.value.length)}catch(x){}} copy(link,t,'Copied!'); if(inp) inp.setAttribute('readonly','')}
else if(act==='copy-post'){e.preventDefault(); copy(post,t,'Copied!')}
else if(act==='share-li'){e.preventDefault(); copy(post,t,'Post text copied, paste it in'); setTimeout(function(){window.open('https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(link),'_blank','noopener,noreferrer')},200)}
else if(act==='close'){e.preventDefault(); try{localStorage.setItem(KEY,'1')}catch(x){} apply()}
else if(act==='open'){e.preventDefault(); try{localStorage.removeItem(KEY)}catch(x){} apply()}
},true);
function boot(){apply()}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();
if(window.MutationObserver){var mo=new MutationObserver(function(){if(card()&&!card().hasAttribute('data-open')) apply()}); mo.observe(document.documentElement,{childList:true,subtree:true})}
})();`;
function rfOgTags(cfg, url) {
  const title = cfg.ogTitle || (cfg.brand + " | Sign up free");
  const desc = cfg.ogDesc || ("Create a free " + cfg.brand + " account. No card needed.");
  const canon = url.origin + "/signup" + (url.search || "");
  const img = cfg.ogImage || (url.origin + "/signup/rf/og.jpg");
  return `<meta property="og:type" content="website"><meta property="og:site_name" content="${rfEsc(cfg.brand)}"><meta property="og:title" content="${rfEsc(title)}"><meta property="og:description" content="${rfEsc(desc)}"><meta property="og:url" content="${rfEsc(canon)}"><meta property="og:image" content="${rfEsc(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${rfEsc(title)}"><meta name="twitter:description" content="${rfEsc(desc)}"><meta name="twitter:image" content="${rfEsc(img)}">`;
}
function rfCardHtml(cfg, d, msg) {
  const a = cfg.accent || "#2563eb", st = d.state;
  if (!st.referral_open && !d.owed_cents && !d.paid_cents) return "";
  const post = rfSharePost(cfg, d.link);
  const xUrl = "https://twitter.com/intent/tweet?text=" + encodeURIComponent(rfShareLine(cfg)) + "&url=" + encodeURIComponent(d.link);
  const liUrl = "https://www.linkedin.com/sharing/share-offsite/?url=" + encodeURIComponent(d.link);
  const fbUrl = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(d.link);
  const btn = `display:inline-flex;align-items:center;justify-content:center;gap:6px;border:0;border-radius:8px;padding:8px 12px;font:600 13px system-ui;cursor:pointer;text-decoration:none;white-space:nowrap`;
  const shareBtns = st.referral_open && !d.at_max ? `<div class="rf-share" style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0">
<a href="${rfEsc(xUrl)}" target="_blank" rel="noopener noreferrer" style="${btn};background:#111;color:#fff">Share on X</a>
<a href="${rfEsc(liUrl)}" target="_blank" rel="noopener noreferrer" data-rf="share-li" style="${btn};background:#0a66c2;color:#fff">Share on LinkedIn</a>
<a href="${rfEsc(fbUrl)}" target="_blank" rel="noopener noreferrer" style="${btn};background:#1877f2;color:#fff">Share on Facebook</a>
<button type="button" data-rf="copy-post" style="${btn};background:#f1f5f9;color:#111827;border:1px solid #cbd5e1">Copy post</button>
</div>
<p class="rf-post" style="margin:8px 0 0;font-size:12px;color:#4b5563">${rfEsc(post)}</p>` : "";
  const proof = st.social_open && !d.shared ? `<form method="post" action="/signup/rf/share" style="margin:10px 0 0"><label for="rf-share-url" style="display:block;font-weight:600;font-size:13px;margin:0 0 4px">Posted it? Paste the post link to get $1</label><div style="display:flex;gap:6px"><input id="rf-share-url" name="url" type="url" required placeholder="https://www.linkedin.com/posts/..." style="flex:1;min-width:0;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;font-size:13px"><button type="submit" style="${btn};background:${a};color:#fff">Send</button></div><p style="font-size:12px;color:#6b7280;margin:4px 0 0">First 5 people, one per person, on LinkedIn, X or Facebook. ${rfW("Paid by PayPal after DRV Staffing approves the post.", "Sent by email as a gift card or prepaid card you choose, after DRV Staffing approves the post.")}</p></form>` : d.shared ? `<p style="font-size:12px;color:#6b7280;margin:8px 0 0">Thanks, your post link is in for review.</p>` : "";
  const offer = st.referral_open && d.owner ? `<p style="margin:0 0 8px;font-size:14px">Owner link: each person who ${cfg.useOwner ? rfEsc(cfg.useOwner) : "signs up free with it and uses " + rfEsc(cfg.brand) + " once"} gets <b>$5</b>. No referrer reward is created for your own accounts.</p>` : st.referral_open ? (d.at_max ? `<p style="margin:0 0 8px;font-size:14px">You reached the maximum of 25 paid referrals. Thank you!</p>` : "") : `<p style="margin:0 0 8px;font-size:14px">The referral test has ended. Rewards you already earned will still be reviewed.</p>`;
  const pending = (d.owed_cents || d.waiting || d.paid_cents) ? `<p style="margin:8px 0 0;font-size:13px">${d.owed_cents ? `Pending earnings: <b>${rfMoney(d.owed_cents)}</b>` : ""}${d.waiting ? `${d.owed_cents ? " · " : ""}${d.waiting} signed up, waiting for first use` : ""}${d.paid_cents ? `${d.owed_cents || d.waiting ? " · " : ""}${rfMoney(d.paid_cents)} paid` : ""}</p>` : "";
  const paypal = `<form method="post" action="/signup/rf/paypal" style="margin:10px 0 0"><label for="rf-paypal" style="display:block;font-weight:600;font-size:13px;margin:0 0 4px">${rfW("PayPal email (for payouts)", "Email for your reward")}</label><div style="display:flex;gap:6px"><input id="rf-paypal" name="paypal_email" type="email" autocomplete="email" placeholder="you@example.com" value="${rfEsc(d.paypal_email || "")}" style="flex:1;min-width:0;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;font-size:13px"><button type="submit" style="${btn};background:#f1f5f9;color:#111827;border:1px solid #cbd5e1">Save</button></div><p style="font-size:12px;color:#6b7280;margin:4px 0 0">${rfW("Optional. We use this only to send a reward by PayPal after it is approved. No money is sent automatically.", "Optional. Your reward is emailed to your account email unless you enter a different one. It is sent as a gift card or prepaid card you choose, only after it is approved. Nothing is sent automatically.")}</p></form>`;
  const rules = `<details class="rf-rules" style="margin:8px 0 0"><summary style="cursor:pointer;font-size:12px;color:#6b7280">Rules</summary><p style="font-size:11px;color:#6b7280;margin:6px 0 0">Limited-time test. Give $5, get $5, up to 25 paid referrals per person. The test ends when the $2,500 total is used up. A referral counts after the new person ${cfg.useRule ? cfg.useRule : "signs up free and uses the tool once"}. Self-referrals, duplicate people or devices, and disposable emails do not count. ${rfW("Every reward is paid by PayPal after DRV Staffing approves it. Add your PayPal email below so we know where to send it.", "Every reward is sent by email, as a gift card or prepaid card you choose, after DRV Staffing approves it. Add a different email below if you do not want it sent to your account email.")}</p></details>`;
  const linkRow = st.referral_open && !d.at_max ? `<label for="rf-link" style="display:block;font-weight:600;font-size:13px;margin:0 0 4px">Your link</label><div style="display:flex;gap:6px;align-items:stretch"><input id="rf-link" readonly value="${rfEsc(d.link)}" style="flex:1;min-width:0;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font:12px ui-monospace,Menlo,monospace;background:#f8fafc"><button type="button" data-rf="copy-link" style="${btn};background:${a};color:#fff;min-width:76px">Copy</button></div>` : "";
  return `<div id="rf-card" data-link="${rfEsc(d.link)}" data-post="${rfEsc(post)}" data-open="1" style="font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827;position:relative;z-index:40;width:100%;box-sizing:border-box;background:#fff;border-bottom:1px solid #e5e7eb">
<button type="button" class="rf-chip" data-rf="open" style="display:none;width:100%;text-align:left;background:#fff;border:0;padding:10px 14px;font:600 14px system-ui;color:${a};cursor:pointer">Refer and earn</button>
<div class="rf-panel" style="padding:12px 14px 14px;max-width:640px">
<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
<h2 style="font-size:16px;line-height:1.3;margin:0;font-weight:700;color:#111827">Give $5, get $5. Share your link.</h2>
<button type="button" data-rf="close" aria-label="Close" style="flex:0 0 auto;width:32px;height:32px;border:0;background:transparent;font:700 20px/1 system-ui;color:#6b7280;cursor:pointer">×</button>
</div>
${msg ? `<p style="background:#f1f5f9;border-radius:7px;padding:7px 9px;margin:8px 0 0;font-size:13px">${rfEsc(msg)}</p>` : ""}
${offer}${linkRow}${shareBtns}${proof}${pending}${paypal}${rules}
</div>
<style>#rf-card[data-open="0"] .rf-panel{display:none}#rf-card[data-open="0"] .rf-chip{display:block}#rf-card[data-open="1"] .rf-chip{display:none}#rf-card *{box-sizing:border-box}</style>
${rfCardScript()}
</div>`;
}
function rfBannerHtml(cfg, arm) {
  const a = cfg.accent || "#2563eb", amt = arm === "offer1" ? "$1" : "$5";
  return `<div id="rf-banner" style="background:${a}14;border:1px solid ${a}55;color:#111827;border-radius:10px;padding:10px 12px;margin:0 0 14px;font-size:14px">${arm === "referral" ? "<b>You were referred.</b> " : "<b>Sign-up bonus.</b> "}Sign up free, ${cfg.useBanner ? rfEsc(cfg.useBanner) : "use " + rfEsc(cfg.brand) + " once"}, and you get <b>${amt}</b> as a thank-you. Limited-time test, one per person, ${rfW("paid by PayPal after approval.", "sent by email as a gift card or prepaid card you choose, after approval.")}</div>`;
}
// Admin: global JSON list + per-source sign-up counts + committed vs budget.
async function rfAdmin(req, env, url, cfg) {
  const db = env.REFDB; await rfEnsure(db);
  if (!rfAdminOk(req, cfg.adminToken(env))) return rfJson({ error: "not authorized" }, 401);
  const p = url.pathname;
  if (req.method === "GET") {
    const test = url.searchParams.get("test") === "1" ? 1 : 0;
    const st = await rfState(db, test);
    const ppc = rfPayConf(env); let ppRefresh = null;
    if (ppc) { try { ppRefresh = await rfPpRefreshAll(env); } catch (e) { ppRefresh = { error: String(e && e.message || e).slice(0, 120) }; } }
    const ledger = (await db.prepare("SELECT l.id,l.kind,l.source,l.site,l.payee_email,l.amount_cents,l.status,l.detail,l.note,l.created_at,l.updated_at,l.referral_id,r.referee_email,r.referrer_email,COALESCE(l.paypal_email,p.paypal_email) AS paypal_email FROM rf_ledger l LEFT JOIN rf_referrals r ON r.id=l.referral_id LEFT JOIN rf_payees p ON p.email_norm=l.payee_norm WHERE l.test=? ORDER BY l.id DESC LIMIT 1000").bind(test).all()).results || [];
    const refs = (await db.prepare("SELECT id,site,code,referrer_email,referee_email,status,reason,evidence,created_at,used_at,eligible_at FROM rf_referrals WHERE test=? ORDER BY id DESC LIMIT 1000").bind(test).all()).results || [];
    const src = (await db.prepare("SELECT site,source,COUNT(*) n FROM rf_signups WHERE test=? AND email NOT LIKE '%@example.com' GROUP BY site,source").bind(test).all()).results || [];
    const z = () => ({ organic: 0, invite: 0, offer1: 0, offer5: 0, referral: 0 }); const by = {}; const tot = z();
    for (const r of src) { (by[r.site] ||= z())[r.source] = r.n; tot[r.source] = (tot[r.source] || 0) + r.n; }
    const armRows = (await db.prepare("SELECT CASE WHEN code LIKE 'offer%' THEN code ELSE 'referral' END arm, status, COUNT(*) n FROM rf_referrals WHERE test=? AND referee_email NOT LIKE '%@example.com' GROUP BY 1,2").bind(test).all()).results || [];
    const arms = {}; for (const r of armRows) (arms[r.arm] ||= {})[r.status] = r.n;
    const sum = (f) => ledger.filter(f).reduce((a, x) => a + x.amount_cents, 0);
    const lastPay = {}; for (const x of ((await db.prepare("SELECT ledger_id,status,error,batch_id,updated_at FROM rf_payouts WHERE id IN (SELECT MAX(id) FROM rf_payouts GROUP BY ledger_id)").all()).results || [])) lastPay[x.ledger_id] = x;
    const paidToday = await rfPpToday(db, test);
    return rfJson({
      program: { budget: rfMoney(st.budget), committed: rfMoney(st.committed), remaining: rfMoney(st.remaining), committed_cents: st.committed, budget_cents: st.budget, referral_offer_showing: st.referral_open, social_offer_showing: st.social_open, social_shares_used: `${st.social_count} of ${RF_SOCIAL_MAX}`, paused: st.paused, payout_method: st.payout_method || "(not set)", paypal: { provider: RF_PROV, connected: !!ppc, env: ppc ? ppc.env : null, daily_cap: rfMoney(RF_PAYOUT_DAILY_CENTS), paid_today: rfMoney(paidToday), note: ppc ? (rfIsTm(ppc) ? (!ppc.campaign && !ppc.products.length ? "Tremendous connected, but no campaign yet: set TREMENDOUS_CAMPAIGN_ID. " : "") + (ppc.env === "live" ? "LIVE: Approve and pay sends real rewards funded from the Tremendous account." : "Sandbox: test rewards only, no real money.") : (ppc.env === "live" ? "LIVE: Approve and pay sends real money from the PayPal business account." : "Sandbox: test money only.")) : "PayPal not connected yet. Add Worker secrets PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET and PAYPAL_ENV (sandbox or live)." }, rules: "Arms: plain /signup and invite links pay nothing; ?offer=1 pays the new user $1; ?offer=5 pays the new user $5; ?ref=CODE pays the new user $5 and the referrer $5 (max 25 per referrer = $125); $1 per social share, 5 total, one per person; everything stops at $2,500 committed (pending + approved + paid). " + rfW("Payouts are paid by PayPal after DRV Staffing approves them.", "Rewards are emailed as a gift card or prepaid card after DRV Staffing approves them.") },
      totals: { pending_cents: sum((x) => x.status === "pending"), approved_cents: sum((x) => x.status === "approved"), paid_cents: sum((x) => x.status === "paid") },
      arm_funnel: { note: "Rewarded arms only. awaiting_use = signed up, not used yet; eligible = used once, reward reserved; closed = budget/cap reached; rejected = fraud checks.", arms },
      signups_by_source: { since: "Dec 6, 2026 (when source tagging started); @example.com tests excluded", total: tot, by_site: by },
      pending_payouts: ledger.filter((x) => x.status === "pending" || x.status === "approved").map((x) => ({ id: x.id, who: x.payee_email, site: x.site, amount: rfMoney(x.amount_cents), source: x.source, role: x.kind === "referral_referee" ? "referred new user ($5)" : x.kind === "referral_referrer" ? "referrer ($5)" : x.kind === "offer_new_user" ? (x.source === "offer1" ? "sign-up offer ($1)" : "sign-up offer ($5)") : x.kind === "owner_test" ? "owner test ($1, payout check)" : "social share ($1)", status: x.status, payout_status: (lastPay[x.id] || {}).status || undefined, payout_error: (lastPay[x.id] || {}).error || undefined, payout_batch_id: (lastPay[x.id] || {}).batch_id || undefined, paypal_email: x.paypal_email || undefined, post_url: x.detail || undefined, referred_user: x.kind === "referral_referrer" ? x.referee_email : undefined, referred_by: x.kind === "referral_referee" ? x.referrer_email : undefined, created_at: x.created_at })),
      recently_paid: ledger.filter((x) => x.status === "paid").slice(0, 20).map((x) => ({ id: x.id, who: x.payee_email, paypal_email: x.paypal_email || undefined, site: x.site, amount: rfMoney(x.amount_cents), source: x.source, payout_batch_id: (lastPay[x.id] || {}).batch_id || undefined, updated_at: x.updated_at })),
      ledger, referrals: refs,
      how_to_review: "POST /api/admin/invites/referrals/pay with {\"ids\":[ledger id]} approves and pays by " + rfW("PayPal", "Tremendous") + " (only when " + rfW("PayPal", "Tremendous") + " is connected; one payout per reward; $100 per day max). POST .../payouts/refresh re-checks PENDING or UNCLAIMED payouts. Or POST /api/admin/invites/referrals/status with JSON {\"ids\":[ledger ids],\"status\":\"approved\"|\"paid\"|\"rejected\",\"note\":\"...\"}. Rejecting frees that amount from the budget.",
    });
  }
  let b = {}; try { b = await req.json(); } catch {}
  if (p.endsWith("/pay") && req.method === "POST") { // only the admin token gets here; one click = one batch of at most 10 rewards
    const ids = [...new Set((Array.isArray(b.ids) ? b.ids : [b.id]).map(Number).filter((x) => x > 0))].slice(0, 10);
    if (!ids.length) return rfJson({ error: "need ids" }, 400);
    const pcf = rfPayConf(env), pname = rfW("PayPal", "Tremendous");
    if (!pcf) return rfJson({ ok: false, error: pname + " not connected yet", results: ids.map((id) => ({ id, ok: false, code: "not_connected", error: pname + " not connected yet" })) }, 503);
    const t = rfTestOpts(req, cfg, env), tt = t && pcf.env === "mock" ? { budget: t.budget, perRef: t.perRef, dailyCap: Number(req.headers.get("x-referral-test-daily-cap")) || 0 } : null;
    const results = []; for (const id of ids) { try { results.push(await rfPayOne(env, id, tt || {})); } catch (e) { console.error("rf pay", e && e.message); results.push({ id, ok: false, code: "error", error: String(e && e.message || e).slice(0, 160) }); } }
    return rfJson({ ok: results.every((x) => x.ok), results });
  }
  if (p.endsWith("/payouts/refresh") && req.method === "POST") return rfJson(await rfPpRefreshAll(env));
  if (p.endsWith("/status") && req.method === "POST") {
    const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).map(Number).filter((x) => x > 0), s = String(b.status || "");
    if (["paid", "rejected", "pending"].includes(s)) { const busy = []; for (const id of ids) { const o = await db.prepare("SELECT 1 FROM rf_payouts WHERE ledger_id=? AND status IN ('CLAIMED','UNKNOWN','PENDING','UNCLAIMED','ONHOLD','SUCCESS') LIMIT 1").bind(id).first(); if (o) busy.push(id); } if (busy.length) return rfJson({ error: "A " + rfW("PayPal payout", "Tremendous payout") + " is in progress or complete for reward(s) " + busy.join(", ") + ". Use Refresh " + rfW("PayPal", "Tremendous") + " status instead.", blocked: busy }, 409); }
    if (!["approved", "paid", "rejected", "pending"].includes(s) || !ids.length) return rfJson({ error: "need ids and status approved|paid|rejected|pending" }, 400);
    let n = 0;
    for (const id of ids) {
      if (s === "pending") { // re-open only if the budget still has room
        const r = await db.prepare(`UPDATE rf_ledger SET status='pending', updated_at=?2 WHERE id=?1 AND status='rejected' AND (SELECT COALESCE(SUM(amount_cents),0) FROM rf_ledger WHERE test=rf_ledger.test AND status IN ('pending','approved','paid')) + amount_cents <= ${RF_BUDGET_CENTS}`).bind(id, rfNow()).run(); n += r.meta.changes || 0; continue;
      }
      const r = await db.prepare("UPDATE rf_ledger SET status=?, note=COALESCE(?,note), updated_at=? WHERE id=?").bind(s, b.note ? String(b.note).slice(0, 300) : null, rfNow(), id).run(); n += r.meta.changes || 0;
    }
    return rfJson({ ok: true, updated: n });
  }
  if (p.endsWith("/settings") && req.method === "POST") {
    if (b.payout_method != null) await db.prepare("INSERT INTO rf_settings (k,v) VALUES ('payout_method',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(String(b.payout_method).slice(0, 120)).run();
    if (b.paused != null) await db.prepare("INSERT INTO rf_settings (k,v) VALUES ('paused',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(b.paused ? "1" : "0").run();
    return rfJson({ ok: true, state: await rfState(db) });
  }
  if (p.endsWith("/purge-test") && req.method === "POST") { // removes ONLY rows flagged test=1 or @example.com rows
    const out = [];
    for (const t of ["rf_ledger", "rf_referrals", "rf_signups", "rf_codes"]) { const col = t === "rf_ledger" ? "payee_email" : t === "rf_referrals" ? "referee_email" : "email"; const r = await db.prepare(`DELETE FROM ${t} WHERE test=1 OR ${col} LIKE '%@example.com'${t === "rf_referrals" ? " OR referrer_email LIKE '%@example.com'" : ""}`).run(); out.push([t, r.meta.changes]); } const pq = await db.prepare("DELETE FROM rf_payouts WHERE test=1 OR receiver LIKE '%@example.com'").run(); out.push(["rf_payouts", pq.meta.changes]); const pe = await db.prepare("DELETE FROM rf_payees WHERE email_norm LIKE '%@example.com' OR paypal_email LIKE '%@example.com'").run(); out.push(["rf_payees", pe.meta.changes]);
    return rfJson({ ok: true, deleted: out });
  }
  if (p.endsWith("/recheck") && req.method === "POST" && cfg.recheck) return rfJson(await cfg.recheck(env, req));
  return rfJson({ error: "not found" }, 404);
}

// ===== PayPal Payouts (Dec 6, 2026) =====
// Runs only when the admin token clicks "Approve and pay". Never on a schedule. Credentials come from Worker secrets
// PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET and PAYPAL_ENV (sandbox|live; anything else or missing means sandbox, so no real money by accident).
// One payout per reward: sender_batch_id = "rf-<reward id>" (a retry after a definite failure adds "-a<attempt>"), also sent as PayPal-Request-Id.
var RF_PAYOUT_DAILY_CENTS = 10000;
var RF_PP_LIVE = ["CLAIMED", "UNKNOWN", "PENDING", "UNCLAIMED", "ONHOLD", "SUCCESS"]; // block a new attempt and count toward the daily cap
var RF_PP_OPEN = ["PENDING", "UNCLAIMED", "ONHOLD"]; // waiting on PayPal or the recipient: refreshed on demand
var RF_PP_BAD = new Set(["FAILED", "RETURNED", "BLOCKED", "REFUNDED", "REVERSED", "DENIED", "CANCELED"]);
var rfEtDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

// ===== Payout provider switch (Dec 6, 2026) =====
// PAYOUT_PROVIDER = "tremendous" switches payouts (and the wording below) to Tremendous, but only when TREMENDOUS_API_KEY is also set.
// Missing, "paypal" or anything else keeps today's PayPal behaviour and wording exactly. Worker secrets for Tremendous:
//   TREMENDOUS_API_KEY (required), TREMENDOUS_ENV (sandbox|production, default sandbox), TREMENDOUS_FUNDING_SOURCE_ID (default BALANCE),
//   TREMENDOUS_CAMPAIGN_ID (the campaign that defines which gift cards / prepaid cards the recipient can pick; or TREMENDOUS_PRODUCT_IDS, comma separated).
var RF_PROV = "paypal";
function rfProvider(env) { return String(env.PAYOUT_PROVIDER || "").trim().toLowerCase() === "tremendous" && String(env.TREMENDOUS_API_KEY || "").trim() ? "tremendous" : "paypal"; }
function rfSetProv(env) { RF_PROV = rfProvider(env); }
var rfW = (pp, tm) => (RF_PROV === "tremendous" ? tm : pp); // wording switch: first text = PayPal (live today), second = Tremendous
function rfTmConf(env) {
  const key = String(env.TREMENDOUS_API_KEY || "").trim(); if (!key) return null;
  const e = String(env.TREMENDOUS_ENV || "sandbox").toLowerCase();
  const extra = { provider: "tremendous", key, funding: String(env.TREMENDOUS_FUNDING_SOURCE_ID || "BALANCE").trim(), campaign: String(env.TREMENDOUS_CAMPAIGN_ID || "").trim(), products: String(env.TREMENDOUS_PRODUCT_IDS || "").split(",").map((x) => x.trim()).filter(Boolean) };
  if (e === "mock" && env.TREMENDOUS_MOCK_BASE) return Object.assign({ env: "mock", base: String(env.TREMENDOUS_MOCK_BASE).replace(/\/+$/, "") }, extra); // local tests only
  const live = e === "production" || e === "live"; // anything else means sandbox, so no real money by accident
  return Object.assign({ env: live ? "live" : "sandbox", base: live ? "https://api.tremendous.com/api/v2" : "https://testflight.tremendous.com/api/v2" }, extra);
}
function rfPayConf(env) { return rfProvider(env) === "tremendous" ? rfTmConf(env) : rfPpConf(env); }
var rfIsTm = (pp) => !!pp && pp.provider === "tremendous";
async function rfTmCall(tm, method, path, body) {
  const h = { authorization: "Bearer " + tm.key, accept: "application/json" }; if (body) h["content-type"] = "application/json";
  const r = await fetch(tm.base + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, j };
}
function rfTmErr(j) { try { const e = j && j.errors; if (!e) return "Tremendous error"; const pl = e.payload && typeof e.payload === "object" ? JSON.stringify(e.payload) : (e.payload || ""); return String([e.message, pl].filter(Boolean).join(": ")).slice(0, 240); } catch { return "Tremendous error"; } }
// Tremendous order -> our payout status vocabulary. Order statuses: OPEN, PENDING APPROVAL, PENDING INTERNAL PAYMENT APPROVAL, PENDING SETTLEMENT, EXECUTED, FAILED, CANCELED.
// Reward delivery statuses: PENDING, SCHEDULED, SUCCEEDED, FAILED. "paid" = order EXECUTED and the email delivered.
function rfTmMap(o) {
  const os = String(o && o.status || "").toUpperCase(), rw = (o && o.rewards && o.rewards[0]) || {}, ds = String(rw.delivery && rw.delivery.status || "").toUpperCase();
  if (os === "CANCELED") return { st: "CANCELED", err: "Tremendous canceled the order" };
  if (os === "FAILED") return { st: "FAILED", err: "Tremendous order failed (for example not enough funds)" };
  if (os === "EXECUTED") {
    if (ds === "FAILED") return { st: "ONHOLD", err: "Order paid but the email could not be delivered. Do not resend: check the reward in the Tremendous dashboard." }; // funds are spent, so block a second order
    if (!ds || ds === "SUCCEEDED") return { st: "SUCCESS" };
    return { st: "PENDING" }; // PENDING / SCHEDULED: paid, email going out
  }
  return { st: "PENDING" }; // OPEN, PENDING APPROVAL, PENDING INTERNAL PAYMENT APPROVAL, PENDING SETTLEMENT
}
async function rfTmSync(env, tm, p) { // ask Tremendous for one order's current status (by order id, else by our external_id)
  const ref = p.batch_id || p.sender_batch_id; if (!ref) return p.status;
  const r = await rfTmCall(tm, "GET", "/orders/" + encodeURIComponent(ref));
  if (!r.ok) return p.status;
  const o = r.j && r.j.order; if (!o) return p.status;
  const m = rfTmMap(o), rw = (o.rewards && o.rewards[0]) || {};
  if (m.st !== p.status || (m.err && m.err !== p.error)) await rfPpApply(env.REFDB, Object.assign({}, p, { batch_id: p.batch_id || o.id }), m.st, m.err || "", rw.id || null);
  return m.st;
}
async function rfTmSend(env, tm, claimed, sid, id, receiver, amount) { // create (or idempotently re-create) the order; external_id = our payout id, so a repeat never sends twice
  const db = env.REFDB;
  const reward = { value: { denomination: amount / 100, currency_code: "USD" }, delivery: { method: "EMAIL" }, recipient: { email: receiver },
    meta: { sender_name: "DRV Staffing", subject_line: "Your reward from DRV Staffing", message: "Thank you for trying our tools. Pick your reward below." } };
  if (tm.campaign) reward.campaign_id = tm.campaign; else reward.products = tm.products;
  const body = { external_id: sid, payment: { funding_source_id: tm.funding }, reward };
  let r;
  try { r = await rfTmCall(tm, "POST", "/orders", body); }
  catch (e) { await db.prepare("UPDATE rf_payouts SET status='UNKNOWN', error=?, updated_at=? WHERE id=?").bind(String(e && e.message || e).slice(0, 240), rfNow(), claimed.id).run(); return { id, ok: false, code: "unknown", error: "Could not confirm with Tremendous (" + String(e && e.message || e).slice(0, 120) + "). Click again to retry safely; the same order id means it will not send twice." }; }
  if (!r.ok) {
    const err = rfTmErr(r.j);
    if (r.status >= 500 || r.status === 429) { await db.prepare("UPDATE rf_payouts SET status='UNKNOWN', error=?, updated_at=? WHERE id=?").bind(err, rfNow(), claimed.id).run(); return { id, ok: false, code: "unknown", error: "Tremendous is busy (" + (err || "HTTP " + r.status) + "). Click again to retry safely." }; }
    if (r.status === 409) { await db.prepare("UPDATE rf_payouts SET status='UNKNOWN', error=?, updated_at=? WHERE id=?").bind("Conflict: an order with this id already exists with different details. " + err, rfNow(), claimed.id).run(); return { id, ok: false, code: "unknown", error: "Tremendous already has an order for this reward id with different details. Check the Tremendous dashboard before paying again." }; }
    await rfPpApply(db, claimed, "FAILED", (r.status === 401 ? "Tremendous sign-in failed (check the API key): " : "") + (err || "Tremendous rejected the order (HTTP " + r.status + ")"), null);
    return { id, ok: false, code: "failed", error: err || "Tremendous rejected the order", paypal_status: "FAILED", provider: "tremendous" };
  }
  const o = (r.j && r.j.order) || {}, rw = (o.rewards && o.rewards[0]) || {}, m = rfTmMap(o);
  await db.prepare("UPDATE rf_payouts SET batch_id=?, status='PENDING', updated_at=? WHERE id=?").bind(o.id || null, rfNow(), claimed.id).run();
  claimed.batch_id = o.id || null; claimed.status = "PENDING";
  if (m.st !== "PENDING" || rw.id) await rfPpApply(db, claimed, m.st, m.err || "", rw.id || null);
  const fin = await db.prepare("SELECT status, error FROM rf_payouts WHERE id=?").bind(claimed.id).first();
  return { id, ok: !RF_PP_BAD.has(fin.status), paid: fin.status === "SUCCESS", paypal_status: fin.status, provider: "tremendous", payout_batch_id: o.id || undefined, error: fin.error || undefined, env: tm.env };
}
function rfPpConf(env) {
  const id = env.PAYPAL_CLIENT_ID, sec = env.PAYPAL_CLIENT_SECRET; if (!id || !sec) return null;
  let e = String(env.PAYPAL_ENV || "sandbox").toLowerCase();
  if (e === "mock" && env.PAYPAL_MOCK_BASE) return { id, sec, env: "mock", base: String(env.PAYPAL_MOCK_BASE).replace(/\/+$/, "") }; // local tests only: the live Workers have no PAYPAL_MOCK_BASE
  if (e !== "live" && e !== "sandbox") e = "sandbox";
  return { id, sec, env: e, base: e === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com" };
}
var rfPpTok = {};
async function rfPpToken(pp, force) {
  const k = pp.base + "|" + pp.id, c = rfPpTok[k];
  if (!force && c && c.exp > Date.now() + 60000) return c.t;
  const r = await fetch(pp.base + "/v1/oauth2/token", { method: "POST", headers: { authorization: "Basic " + btoa(pp.id + ":" + pp.sec), "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: "grant_type=client_credentials" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error("PayPal sign-in failed (HTTP " + r.status + (j.error_description ? ": " + String(j.error_description).slice(0, 80) : "") + "). Check the Client ID, Secret and sandbox/live setting.");
  rfPpTok[k] = { t: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 };
  return j.access_token;
}
async function rfPpCall(pp, method, path, body, reqId) {
  for (let i = 0; i < 2; i++) {
    const tok = await rfPpToken(pp, i === 1);
    const h = { authorization: "Bearer " + tok, accept: "application/json" }; if (body) h["content-type"] = "application/json"; if (reqId) h["paypal-request-id"] = reqId;
    const r = await fetch(pp.base + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401 && i === 0) continue;
    const j = await r.json().catch(() => ({}));
    return { status: r.status, ok: r.ok, j };
  }
}
function rfPpErr(j) { try { const d = (j.details && j.details[0] && (j.details[0].issue || j.details[0].description)) || ""; return String([j.name, j.message, d].filter(Boolean).join(": ")).slice(0, 240); } catch { return "PayPal error"; } }
async function rfPpApply(db, p, status, err, itemId) { // record PayPal's item status on the payout row and move the reward accordingly
  const now = rfNow();
  await db.prepare("UPDATE rf_payouts SET status=?, error=?, item_id=COALESCE(?,item_id), updated_at=? WHERE id=?").bind(status, err || null, itemId || null, now, p.id).run();
  if (status === "SUCCESS") await db.prepare("UPDATE rf_ledger SET status='paid', note=?, updated_at=? WHERE id=? AND status IN ('pending','approved')").bind((String(p.env || "").startsWith("tm-") ? "Tremendous order " + (p.batch_id || "") + " paid" : "PayPal payout " + (p.batch_id || "") + " SUCCESS").slice(0, 300), now, p.ledger_id).run();
  else if (RF_PP_BAD.has(status)) await db.prepare("UPDATE rf_ledger SET status='approved', note=?, updated_at=? WHERE id=? AND status IN ('pending','approved','paid')").bind(((String(p.env || "").startsWith("tm-") ? "Tremendous order " : "PayPal payout ") + status + (err ? ": " + err : "")).slice(0, 300), now, p.ledger_id).run();
}
async function rfPpSync(env, pp, p) { // ask PayPal (or Tremendous) for one payout's current item status
  if (rfIsTm(pp) !== String(p.env || "").startsWith("tm-")) return p.status; // a row from the other provider: leave it alone
  if (rfIsTm(pp)) return rfTmSync(env, pp, p);
  if (!p.batch_id) return p.status;
  const r = await rfPpCall(pp, "GET", "/v1/payments/payouts/" + encodeURIComponent(p.batch_id));
  if (!r.ok) return p.status;
  const it = (r.j.items || [])[0]; if (!it) return p.status;
  const st = String(it.transaction_status || "").toUpperCase(); if (!st) return p.status;
  const err = it.errors ? rfPpErr(it.errors) : (RF_PP_BAD.has(st) ? "PayPal reported " + st : "");
  if (st !== p.status || (err && err !== p.error)) await rfPpApply(env.REFDB, p, st, err, it.payout_item_id);
  return st;
}
async function rfPpRefreshAll(env) {
  const pp = rfPayConf(env); if (!pp) return { connected: false, checked: 0 };
  const rows = (await env.REFDB.prepare(rfIsTm(pp) ? "SELECT * FROM rf_payouts WHERE status IN ('PENDING','UNCLAIMED','ONHOLD') AND env LIKE 'tm-%' ORDER BY id LIMIT 25" : "SELECT * FROM rf_payouts WHERE status IN ('PENDING','UNCLAIMED','ONHOLD') AND batch_id IS NOT NULL AND (env IS NULL OR env NOT LIKE 'tm-%') ORDER BY id LIMIT 25").all()).results || [];
  const out = []; for (const p of rows) { try { out.push([p.ledger_id, await rfPpSync(env, pp, p)]); } catch (e) { out.push([p.ledger_id, "error: " + String(e && e.message || e).slice(0, 80)]); } }
  return { connected: true, provider: rfIsTm(pp) ? "tremendous" : "paypal", env: pp.env, checked: rows.length, results: out };
}
async function rfPpToday(db, test) { const r = await db.prepare(`SELECT COALESCE(SUM(amount_cents),0) c FROM rf_payouts WHERE day=?1 AND test=?2 AND status IN ('CLAIMED','UNKNOWN','PENDING','UNCLAIMED','ONHOLD','SUCCESS')`).bind(rfEtDay(), test).first(); return Number(r.c || 0); }
async function rfPayOne(env, id, opts) {
  opts = opts || {}; const db = env.REFDB; await rfEnsure(db);
  const pp = rfPayConf(env); if (!pp) return { id, ok: false, code: "not_connected", error: rfW("PayPal", "Tremendous") + " not connected yet" };
  const row = await db.prepare("SELECT l.*, p.paypal_email AS pe FROM rf_ledger l LEFT JOIN rf_payees p ON p.email_norm=l.payee_norm WHERE l.id=?").bind(id).first();
  if (!row) return { id, ok: false, code: "not_found", error: "No such reward" };
  if (row.status === "paid") return { id, ok: false, code: "already_paid", error: "Already marked paid" };
  if (row.status === "rejected") return { id, ok: false, code: "rejected", error: "This reward was rejected" };
  if (row.test && pp.env === "live") return { id, ok: false, code: "test_row", error: "Test rewards can only be paid in sandbox mode" };
  const receiver = String(row.paypal_email || row.pe || row.payee_email || "").trim().toLowerCase();
  if (!RF_EMAIL_RE.test(receiver)) return { id, ok: false, code: "bad_email", error: rfW("No valid PayPal or account email for this reward", "No valid email for this reward") };
  const amount = Number(row.amount_cents);
  if (!(amount > 0) || amount > 500) return { id, ok: false, code: "bad_amount", error: "Unexpected reward amount" };
  if (rfIsTm(pp) && !pp.campaign && !pp.products.length) return { id, ok: false, code: "not_configured", error: "Tremendous needs a campaign: set TREMENDOUS_CAMPAIGN_ID (or TREMENDOUS_PRODUCT_IDS) on the Worker" };
  const ex = await db.prepare("SELECT * FROM rf_payouts WHERE ledger_id=? ORDER BY id DESC LIMIT 1").bind(id).first();
  if (ex && ["PENDING", "UNCLAIMED", "ONHOLD", "SUCCESS"].includes(ex.status)) { try { await rfPpSync(env, pp, ex); } catch {} return { id, ok: false, code: "already_sent", error: "Already sent to " + (rfIsTm(pp) ? "Tremendous" : "PayPal") + " (status " + ex.status + ")" }; }
  // guards re-checked at pay time
  const budget = row.test && opts.budget ? opts.budget : RF_BUDGET_CENTS, perRef = row.test && opts.perRef ? opts.perRef : RF_PER_REFERRER;
  const com = await db.prepare(`SELECT ${RF_COMMITTED} c`).bind(row.test).first();
  if (Number(com.c || 0) > budget) return { id, ok: false, code: "over_budget", error: "Program is over its $2,500 budget; payout blocked" };
  if (row.referral_id) {
    const rf = await db.prepare("SELECT status, referrer_norm, code FROM rf_referrals WHERE id=?").bind(row.referral_id).first();
    if (!rf || rf.status !== "eligible") return { id, ok: false, code: "referral_invalid", error: "The referral is no longer eligible" };
    if (row.kind === "referral_referrer") {
      const n = await db.prepare("SELECT COUNT(*) n FROM rf_ledger WHERE kind='referral_referrer' AND payee_norm=? AND test=? AND status IN ('pending','approved','paid')").bind(row.payee_norm, row.test).first();
      if (Number(n.n) > perRef) return { id, ok: false, code: "referrer_cap", error: "This referrer is over the 25-referral limit; payout blocked" };
    }
  }
  const dailyCap = opts.dailyCap || RF_PAYOUT_DAILY_CENTS, day = rfEtDay();
  let sid, attempt;
  if (ex && ex.status === "CLAIMED" && Date.now() - Date.parse(ex.updated_at || ex.created_at) < 30000) return { id, ok: false, code: "busy", error: "A payout for this reward is already being sent. Wait a moment, then Refresh " + (rfIsTm(pp) ? "Tremendous" : "PayPal") + " status." };
  if (ex && ["CLAIMED", "UNKNOWN"].includes(ex.status)) { sid = ex.sender_batch_id; attempt = ex.attempt; } // resend with the same ids: PayPal treats it as the same request
  else {
    attempt = ex ? Number(ex.attempt) + 1 : 1; sid = attempt === 1 ? "rf-" + id : "rf-" + id + "-a" + attempt;
    let ins; try {
      ins = await db.prepare(`INSERT INTO rf_payouts (ledger_id,attempt,sender_batch_id,status,amount_cents,receiver,env,day,test,created_at,updated_at)
        SELECT l.id,?2,?3,'CLAIMED',l.amount_cents,?4,?5,?6,l.test,?7,?7 FROM rf_ledger l
        WHERE l.id=?1 AND l.status IN ('pending','approved')
          AND NOT EXISTS (SELECT 1 FROM rf_payouts x WHERE x.ledger_id=l.id AND x.status IN ('CLAIMED','UNKNOWN','PENDING','UNCLAIMED','ONHOLD','SUCCESS'))
          AND (SELECT COALESCE(SUM(amount_cents),0) FROM rf_payouts y WHERE y.day=?6 AND y.test=l.test AND y.status IN ('CLAIMED','UNKNOWN','PENDING','UNCLAIMED','ONHOLD','SUCCESS')) + l.amount_cents <= ?8`).bind(id, attempt, sid, receiver, (rfIsTm(pp) ? "tm-" : "") + pp.env, day, rfNow(), dailyCap).run();
    } catch (e) { return { id, ok: false, code: "busy", error: "A payout for this reward is already being processed" }; }
    if (!(ins.meta && ins.meta.changes)) {
      const t = await rfPpToday(db, row.test);
      if (t + amount > dailyCap) return { id, ok: false, code: "daily_cap", error: "Daily payout limit of " + rfMoney(dailyCap) + " reached (" + rfMoney(t) + " sent today). Try again tomorrow." };
      return { id, ok: false, code: "busy", error: "A payout for this reward is already being processed" };
    }
  }
  const claimed = await db.prepare("SELECT * FROM rf_payouts WHERE sender_batch_id=?").bind(sid).first();
  await db.prepare("UPDATE rf_ledger SET status='approved', updated_at=? WHERE id=? AND status='pending'").bind(rfNow(), id).run();
  if (rfIsTm(pp)) return rfTmSend(env, pp, claimed, sid, id, receiver, amount);
  const body = { sender_batch_header: { sender_batch_id: sid, email_subject: "Your reward from DRV Staffing", email_message: "Thank you for trying our tools. Your reward is on its way.", recipient_type: "EMAIL" },
    items: [{ recipient_type: "EMAIL", receiver, amount: { currency: "USD", value: (amount / 100).toFixed(2) }, note: "Reward from DRV Staffing. Thank you!", sender_item_id: "rf-" + id }] };
  let r;
  try { r = await rfPpCall(pp, "POST", "/v1/payments/payouts", body, sid); }
  catch (e) { await db.prepare("UPDATE rf_payouts SET status='UNKNOWN', error=?, updated_at=? WHERE id=?").bind(String(e && e.message || e).slice(0, 240), rfNow(), claimed.id).run(); return { id, ok: false, code: "unknown", error: "Could not confirm with PayPal (" + String(e && e.message || e).slice(0, 120) + "). Click again to retry safely; PayPal will not send twice." }; }
  if (!r.ok) {
    const err = rfPpErr(r.j);
    if (r.status >= 500 || r.status === 429) { await db.prepare("UPDATE rf_payouts SET status='UNKNOWN', error=?, updated_at=? WHERE id=?").bind(err, rfNow(), claimed.id).run(); return { id, ok: false, code: "unknown", error: "PayPal is busy (" + (err || "HTTP " + r.status) + "). Click again to retry safely." }; }
    await rfPpApply(db, claimed, "FAILED", err || "PayPal rejected the payout (HTTP " + r.status + ")", null);
    return { id, ok: false, code: "failed", error: err || "PayPal rejected the payout", paypal_status: "FAILED" };
  }
  const batchId = r.j.batch_header && r.j.batch_header.payout_batch_id;
  await db.prepare("UPDATE rf_payouts SET batch_id=?, status='PENDING', updated_at=? WHERE id=?").bind(batchId || null, rfNow(), claimed.id).run();
  claimed.batch_id = batchId; claimed.status = "PENDING";
  let st = "PENDING"; try { st = await rfPpSync(env, pp, claimed); } catch {}
  const fin = await db.prepare("SELECT status, error FROM rf_payouts WHERE id=?").bind(claimed.id).first();
  return { id, ok: !RF_PP_BAD.has(fin.status), paid: fin.status === "SUCCESS", paypal_status: fin.status, payout_batch_id: batchId, error: fin.error || undefined, env: pp.env };
}
var RF_ADMIN_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Referral payouts</title><script src="/signup/rf/admin.js" defer></script><style>body{font:14px/1.45 system-ui,sans-serif;margin:16px;color:#111827}table{border-collapse:collapse;width:100%;margin:8px 0 18px}td,th{border:1px solid #e5e7eb;padding:5px 7px;text-align:left;font-size:13px;vertical-align:top}th{background:#f8fafc}button{padding:4px 8px;margin:1px;cursor:pointer}.k{font-size:22px;font-weight:700}input{padding:7px;width:320px;max-width:100%}</style></head><body><h1>Referral test: pending payouts</h1><form id="t"><input id="tok" type="password" placeholder="Admin token" autocomplete="off"> <button>Open</button></form><div id="out"></div></body></html>`;
var RF_ADMIN_JS = `(function(){var tok=sessionStorage.getItem('rf_tok')||'';var o=document.getElementById('out');function e(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function load(){if(!tok)return;fetch('/api/admin/invites/referrals',{headers:{authorization:'Bearer '+tok}}).then(function(r){if(r.status==401){o.textContent='Wrong token.';return null}return r.json()}).then(function(d){if(!d)return;var p=d.program,h='<p class="k">'+e(p.committed)+' committed of '+e(p.budget)+'</p><p>Remaining '+e(p.remaining)+'. Referral offer showing: '+(p.referral_offer_showing?'yes':'no')+'. Social shares: '+e(p.social_shares_used)+'. Payout method: '+e(p.payout_method)+'.</p><p><b>PayPal:</b> '+(p.paypal.connected?'connected ('+e(p.paypal.env)+'). Sent today '+e(p.paypal.paid_today)+' of '+e(p.paypal.daily_cap)+'. '+e(p.paypal.note):e(p.paypal.note))+' <button data-refresh="1">Refresh PayPal status</button></p><h2>Sign-ups by source</h2><table><tr><th>Site</th><th>Organic</th><th>Invite</th><th>$1 offer</th><th>$5 offer</th><th>Referral</th></tr>';var s=d.signups_by_source.by_site;for(var k in s)h+='<tr><td>'+e(k)+'</td><td>'+s[k].organic+'</td><td>'+s[k].invite+'</td><td>'+s[k].offer1+'</td><td>'+s[k].offer5+'</td><td>'+s[k].referral+'</td></tr>';var t=d.signups_by_source.total;h+='<tr><th>Total</th><th>'+t.organic+'</th><th>'+t.invite+'</th><th>'+t.offer1+'</th><th>'+t.offer5+'</th><th>'+t.referral+'</th></tr></table><h2>Rewarded arms</h2><pre>'+e(JSON.stringify(d.arm_funnel.arms,null,1))+'</pre><h2>Pending payouts</h2><table><tr><th>ID</th><th>Who</th><th>PayPal email</th><th>Site</th><th>Amount</th><th>For</th><th>Status</th><th>Detail</th><th></th></tr>';d.pending_payouts.forEach(function(x){h+='<tr><td>'+x.id+'</td><td>'+e(x.who)+'</td><td>'+e(x.paypal_email||'')+'</td><td>'+e(x.site)+'</td><td>'+e(x.amount)+'</td><td>'+e(x.role)+'</td><td>'+e(x.status)+(x.payout_status?'<br>PayPal: '+e(x.payout_status)+(x.payout_error?' ('+e(x.payout_error)+')':''):'')+'</td><td>'+(x.post_url?'<a target="_blank" rel="noopener noreferrer" href="'+e(x.post_url)+'">'+e(x.post_url)+'</a>':e(x.referred_user?'referred '+x.referred_user:x.referred_by?'referred by '+x.referred_by:''))+'</td><td><button data-pay="'+x.id+'" data-amt="'+e(x.amount)+'" data-who="'+e(x.paypal_email||x.who)+'"'+(p.paypal.connected?'':' disabled')+'>'+(p.paypal.connected?'Approve and pay':'PayPal not connected yet')+'</button><button data-id="'+x.id+'" data-s="approved">Approve</button><button data-id="'+x.id+'" data-s="paid">Mark paid</button><button data-id="'+x.id+'" data-s="rejected">Reject</button></td></tr>'});h+='</table><h2>Referrals</h2><table><tr><th>Site</th><th>Referrer</th><th>New user</th><th>Status</th><th>Reason</th><th>Signed up</th></tr>';d.referrals.forEach(function(r){h+='<tr><td>'+e(r.site)+'</td><td>'+e(r.referrer_email)+'</td><td>'+e(r.referee_email)+'</td><td>'+e(r.status)+'</td><td>'+e(r.reason)+'</td><td>'+e(r.created_at)+'</td></tr>'});o.innerHTML=h+'</table>'})}
document.getElementById('t').addEventListener('submit',function(ev){ev.preventDefault();tok=document.getElementById('tok').value.trim();sessionStorage.setItem('rf_tok',tok);load()});
o.addEventListener('click',function(ev){var rb=ev.target.closest('button[data-refresh]');if(rb){fetch('/api/admin/invites/referrals/payouts/refresh',{method:'POST',headers:{authorization:'Bearer '+tok,'content-type':'application/json'},body:'{}'}).then(function(){load()});return}var pb=ev.target.closest('button[data-pay]');if(pb){if(pb.disabled)return;if(!confirm('Approve and pay '+pb.dataset.amt+' to '+pb.dataset.who+' by PayPal now? This cannot be undone.'))return;pb.disabled=true;fetch('/api/admin/invites/referrals/pay',{method:'POST',headers:{authorization:'Bearer '+tok,'content-type':'application/json'},body:JSON.stringify({ids:[Number(pb.dataset.pay)]})}).then(function(r){return r.json()}).then(function(j){var x=(j.results||[])[0]||j;alert(x.ok?('PayPal accepted it. Status: '+(x.paypal_status||'')+(x.paid?' (paid)':' (waiting for PayPal or the recipient)')):('Not paid: '+(x.error||'unknown error')));load()});return}var b=ev.target.closest('button[data-id]');if(!b)return;if(!confirm(b.dataset.s+' payout '+b.dataset.id+'? (No money moves here.)'))return;fetch('/api/admin/invites/referrals/status',{method:'POST',headers:{authorization:'Bearer '+tok,'content-type':'application/json'},body:JSON.stringify({ids:[Number(b.dataset.id)],status:b.dataset.s})}).then(load)});load()})();`;
// Client beacon for browser-only tools (Pipeline Desk, Deal Desk): one real interaction with the tool after sign-up.
var RF_USED_JS = `(function(){if(!/(?:^|; )rf_uid=/.test(document.cookie))return;var sent=false;function go(ev){if(sent)return;var t=ev.target;if(!t||!t.closest||t.closest('#rf-card'))return;if(ev.type==='click'&&!t.closest('button,[role=button],input[type=submit]'))return;sent=true;try{navigator.sendBeacon('/signup/rf/used',new Blob(['{"e":"'+ev.type+'"}'],{type:'application/json'}))}catch(e){}}setTimeout(function(){document.addEventListener('change',go,true);document.addEventListener('click',go,true)},1500)})();`;
var RF_CARD_JS = `(function(){function go(){if(document.getElementById('rf-card'))return;fetch('/signup/rf/card',{credentials:'same-origin'}).then(function(r){return r.status===200?r.text():''}).then(function(h){if(!h||document.getElementById('rf-card'))return;var d=document.createElement('div');d.innerHTML=h;var c=d.querySelector('#rf-card');if(!c)return;document.body.insertBefore(c,document.body.firstChild);if(!document.querySelector('script[src="/signup/rf/card-ui.js"]')){var s=document.createElement('script');s.src='/signup/rf/card-ui.js';s.defer=true;document.head.appendChild(s)}}).catch(function(){})}if(document.readyState==='complete')setTimeout(go,800);else window.addEventListener('load',function(){setTimeout(go,800)})})();`;
async function rfReadForm(req) { try { const ct = req.headers.get("content-type") || ""; if (/json/.test(ct)) { const j = await req.json(); return j && typeof j === "object" ? j : {}; } const f = await req.formData(); const o = {}; for (const [k, v] of f.entries()) if (typeof v === "string") o[k] = v; return o; } catch { return {}; } }
function rfWithCookies(res, cookies) {
  if (!cookies.length) return res;
  const h = new Headers(res.headers); for (const c of cookies) h.append("set-cookie", c);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
function rfCk(name, val, days) { return `${name}=${encodeURIComponent(val)}; Path=/; Max-Age=${days * 86400}; Secure; SameSite=Lax${name === "rf_uid" ? "" : "; HttpOnly"}`; }
function rfTestOpts(req, cfg, env) {
  if (!rfAdminOk(req, cfg.adminToken(env)) || req.headers.get("x-referral-test") !== "1") return null;
  return { budget: Number(req.headers.get("x-referral-test-budget")) || RF_BUDGET_CENTS, perRef: Number(req.headers.get("x-referral-test-per-referrer")) || RF_PER_REFERRER, socialMax: Number(req.headers.get("x-referral-test-social-max")) || RF_SOCIAL_MAX };
}
// Find the signed-in user's email: site-specific (D1 apps: the site's own /api/me; Supabase: the auth cookie; browser-only tools: the rf_uid cookie set at sign-up).
async function rfWhoami(inner, req, env, ctx, cfg) {
  try {
    if (cfg.whoami) return await cfg.whoami(req, env);
    if (cfg.mePath) {
      if (!req.headers.get("cookie")) return null;
      const u = new URL(req.url);
      const r = await inner.fetch.call(inner, new Request(u.origin + cfg.mePath, { method: "GET", headers: { cookie: req.headers.get("cookie"), "user-agent": req.headers.get("user-agent") || "", "cf-connecting-ip": req.headers.get("cf-connecting-ip") || "0", accept: "application/json" } }), env, ctx);
      if (!r.ok) return null;
      const j = await r.json().catch(() => null); if (!j) return null;
      const em = (j.user && j.user.email) || j.email || (j.account && j.account.email) || (j.me && j.me.email);
      return em ? String(em).toLowerCase() : null;
    }
    const uid = rfCookie(req, "rf_uid"); if (!uid || !/^[a-f0-9]{32}$/.test(uid)) return null;
    await rfEnsure(env.REFDB);
    const row = await env.REFDB.prepare("SELECT email FROM rf_signups WHERE site=? AND uid=?").bind(cfg.site, uid).first();
    return row ? row.email : null;
  } catch (e) { console.error("rf whoami", e && e.message); return null; }
}
async function rfInjectCard(res, inner, req, env, ctx, cfg, msg) {
  const ct = res.headers.get("content-type") || ""; if (!/text\/html/.test(ct) || res.status !== 200) return res;
  const email = await rfWhoami(inner, req, env, ctx, cfg); if (!email) return res;
  if (cfg.onCardView) { try { await cfg.onCardView(env, req, ctx, email); } catch (e) { console.error("rf onCardView", e && e.message); } }
  const d = await rfCardData(env, cfg, email, new URL(req.url).origin);
  const html = rfCardHtml(cfg, d, msg); if (!html) return res;
  let rw = new HTMLRewriter().on("body", { element(e) { e.prepend(html, { html: true }); if (cfg.usedBeacon) e.append('<script src="/signup/rf/used.js" defer></script>', { html: true }); } });
  const h = new Headers(res.headers); h.delete("content-length"); h.set("cache-control", "no-store");
  rfAllowSelfScript(h);
  return rw.transform(new Response(res.body, { status: res.status, statusText: res.statusText, headers: h }));
}
function wrapReferral(inner, cfg) {
  const out = Object.assign({}, inner);
  out.fetch = async function (req, env, ctx) {
    const pass = () => inner.fetch.call(inner, req, env, ctx);
    if (!env.REFDB) return pass();
    rfSetProv(env);
    const rewardsOff = rfRewardsOff(env);
    const url = new URL(req.url), p = url.pathname, m = req.method;
    let served = null;
    try {
      if (p === "/signup/rf/used.js") return new Response(RF_USED_JS, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=300" } });
      if (p === "/signup/rf/card-ui.js") return new Response(RF_CARD_UI_JS, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=300" } });
      if (p === "/signup/rf/og.jpg" && cfg.ogJpeg) return new Response(Uint8Array.from(atob(cfg.ogJpeg), (c) => c.charCodeAt(0)), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } });
      if (p === "/signup/rf/admin.js") return new Response(RF_PROV === "tremendous" ? RF_ADMIN_JS.replace(/PayPal email/g, "Reward email").replace(/PayPal/g, "Tremendous") : RF_ADMIN_JS, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" } });
      if (p === "/signup/rf/admin") return new Response(RF_ADMIN_PAGE, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer", "x-frame-options": "DENY", "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" } });
      if (p.startsWith("/api/admin/invites/referrals")) return rfAdmin(req, env, url, cfg);
      if (p === "/signup/rf/used" && m === "POST") {
        const email = await rfWhoami(inner, req, env, ctx, cfg);
        if (email && cfg.usedBeacon) await rfMarkUsed(env, req, ctx, cfg, email, "browser: first interaction with the tool", rfTestOpts(req, cfg, env));
        return new Response(null, { status: 204 });
      }
      if (p === "/signup/rf/paypal" && m === "POST") {
        if (rewardsOff) return rfRewardsPaused(req);
        const email = await rfWhoami(inner, req, env, ctx, cfg);
        const f = await rfReadForm(req);
        const back = cfg.cardPath || "/app/";
        if (!email) return new Response(null, { status: 303, headers: { location: "/signup", "cache-control": "no-store" } });
        const r = await rfSavePaypal(env.REFDB, email, f.paypal_email);
        if (/json/.test(req.headers.get("accept") || "")) return rfJson(r, r.ok ? 200 : 400);
        return new Response(null, { status: 303, headers: { location: back + (back.includes("?") ? "&" : "?") + "rf=" + (r.ok ? "paypal" : "paypal_error"), "set-cookie": rfCk("rf_msg", r.ok ? rfW("Saved. Rewards will be paid by PayPal after DRV Staffing approves them.", "Saved. Rewards will be emailed to you after DRV Staffing approves them.") : r.error, 1).replace(/Max-Age=\d+/, "Max-Age=120"), "cache-control": "no-store" } });
      }
      if (p === "/signup/rf/share" && m === "POST") {
        if (rewardsOff) return rfRewardsPaused(req);
        const email = await rfWhoami(inner, req, env, ctx, cfg);
        const f = await rfReadForm(req);
        const back = cfg.cardPath || "/app/";
        if (!email) return new Response(null, { status: 303, headers: { location: "/signup", "cache-control": "no-store" } });
        const r = await rfSubmitShare(env, req, ctx, cfg, email, f.url, rfTestOpts(req, cfg, env));
        if (/json/.test(req.headers.get("accept") || "")) return rfJson(r, r.ok ? 200 : 400);
        return new Response(null, { status: 303, headers: { location: back + (back.includes("?") ? "&" : "?") + "rf=" + (r.ok ? "shared" : "share_error"), "set-cookie": rfCk("rf_msg", r.ok ? "Thanks! Your post link is in for review." : r.error, 1).replace(/Max-Age=\d+/, "Max-Age=120"), "cache-control": "no-store" } });
      }
      if (p === "/signup/rf/card.js") return new Response(rewardsOff ? "/* rewards hidden (REWARDS_OFF) */" : RF_CARD_JS, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=300" } });
      if (p === "/signup/rf/card" && m === "GET") { // card markup for apps that render client-side (added after the page has loaded)
        if (rewardsOff) return new Response("", { status: 204, headers: { "cache-control": "no-store" } });
        const email = await rfWhoami(inner, req, env, ctx, cfg); if (!email) return new Response("", { status: 204 });
        if (cfg.onCardView) { try { await cfg.onCardView(env, req, ctx, email); } catch (e) { console.error("rf onCardView", e && e.message); } }
        const msg = rfCookie(req, "rf_msg") || "";
        const html = rfCardHtml(cfg, await rfCardData(env, cfg, email, url.origin), msg);
        const h = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }; const r = new Response(html, { status: html ? 200 : 204, headers: h });
        return msg ? rfWithCookies(r, ["rf_msg=; Path=/; Max-Age=0; Secure; SameSite=Lax; HttpOnly"]) : r;
      }
      if (p === "/signup/rf/me" && m === "GET") {
        const email = await rfWhoami(inner, req, env, ctx, cfg); if (!email) return rfJson({ signed_in: false }, 401);
        const d = await rfCardData(env, cfg, email, url.origin); return rfJson({ link: d.link, pending: rfMoney(d.owed_cents), waiting: d.waiting, offer: d.state.referral_open, share_offer: d.state.social_open && !d.shared });
      }
      // Sign-up page: only a valid ?ref= or ?offer= link shows money. Plain /signup and ?invite= stay as they are. All /signup pages get Open Graph tags for sharing.
      const __sp = cfg.signupPath || "/signup";
      if ((p === __sp || p === __sp + "/") && (m === "GET" || m === "HEAD")) {
        const ref = url.searchParams.get("ref"), inv = url.searchParams.get("invite"), off = url.searchParams.get("offer");
        const res = served = await pass();
        if (res.status !== 200 || !/text\/html/.test(res.headers.get("content-type") || "")) return res;
        if (cfg.onlyRefLinks && (inv || !(ref || off === "1" || off === "5"))) return res; // plain page stays byte-for-byte untouched
        const h = new Headers(res.headers); h.delete("content-length");
        let rw = new HTMLRewriter(); if (!cfg.noOg) rw = rw.on("head", { element(e) { e.append(rfOgTags(cfg, url), { html: true }); } });
        if (!inv && (ref || off === "1" || off === "5")) {
          const row = ref ? await rfLookupCode(env.REFDB, cfg.site, ref) : { code: "offer" + off };
          const arm = ref ? "referral" : "offer" + off;
          const st = row ? await rfState(env.REFDB) : null;
          if (row && st && st.referral_open) {
            rfGa(req, ctx, cfg, "referral_link_view", { signup_source: arm });
            if (arm === "referral") h.append("set-cookie", rfCk("rf_ref", row.code, 30));
            rw = rw.on(cfg.formSelector || 'form[action="/signup/join"]', { element(e) { if (!rewardsOff) e.before(rfBannerHtml(cfg, arm), { html: true }); e.prepend(`<input type="hidden" name="ref" value="${rfEsc(row.code)}">`, { html: true }); } });
          }
        }
        return rw.transform(new Response(res.body, { status: res.status, statusText: res.statusText, headers: h }));
      }
      const isFormPost = p === "/signup/join" || (cfg.formPaths || []).includes(p);
      const isSignupPost = m === "POST" && (isFormPost || (cfg.jsonSignup || []).includes(p));
      if (isSignupPost) {
        const f = await rfReadForm(req.clone());
        const res = served = await pass();
        const ok = isFormPost ? (cfg.formSuccess ? cfg.formSuccess(res) : res.status === 303 || res.status === 302) : res.status >= 200 && res.status < 300;
        if (!ok) return res;
        const cookies = [];
        let device = rfCookie(req, "rf_dev"); if (!device || !/^[a-f0-9]{32}$/.test(device)) { device = rfId(); cookies.push(rfCk("rf_dev", device, 730)); }
        const uid = rfId(); if (cfg.usedBeacon || cfg.setUid) cookies.push(rfCk("rf_uid", uid, 365));
        const invite = String(f.invite || "");
        const refCode = String(f.ref || rfCookie(req, "rf_ref") || "");
        let source = "organic";
        if (invite && cfg.inviteValid && await cfg.inviteValid(env, invite).catch(() => false)) source = "invite";
        else if (refCode && !invite && (RF_CODE_RE.test(refCode) || RF_OFFERS[refCode])) source = "referral"; // offer1/offer5 are resolved inside rfRecordSignup
        const test = rfTestOpts(req, cfg, env);
        const rec = await rfRecordSignup(env, req, ctx, cfg, { email: f.email, source, refCode, test, device, uid });
        if (refCode) cookies.push("rf_ref=; Path=/; Max-Age=0; Secure; SameSite=Lax; HttpOnly");
        let out = rfWithCookies(res, cookies);
        if (test) { const h = new Headers(out.headers); h.set("x-referral-result", JSON.stringify(rec || {})); out = new Response(out.body, { status: out.status, headers: h }); }
        if (!rewardsOff && cfg.cardOnSuccessPage && res.status === 200) {
          const d = await rfCardData(env, cfg, String(f.email || "").trim().toLowerCase(), url.origin);
          const html = rfCardHtml(cfg, d, ""); if (html) { const h = new Headers(out.headers); h.delete("content-length"); out = new HTMLRewriter().on("main", { element(e) { e.after(html, { html: true }); } }).transform(new Response(out.body, { status: out.status, headers: h })); }
        }
        return out;
      }
      // First real use by a signed-in user (D1 apps): a successful tool request.
      if (cfg.actionRe && cfg.actionRe.test(m + " " + p)) {
        const res = served = await pass();
        if (res.status < 400 && req.headers.get("cookie")) {
          const work = (async () => {
            await rfEnsure(env.REFDB);
            if (!(await env.REFDB.prepare("SELECT 1 FROM rf_referrals WHERE site=? AND status='awaiting_use' LIMIT 1").bind(cfg.site).first())) return;
            const email = await rfWhoami(inner, req, env, ctx, cfg); if (email) await rfMarkUsed(env, req, ctx, cfg, email, m + " " + p, rfTestOpts(req, cfg, env));
          })().catch((e) => console.error("rf used", e && e.message));
          if (rfTestOpts(req, cfg, env)) await work; else if (ctx && ctx.waitUntil) ctx.waitUntil(work); else await work;
        }
        return res;
      }
      if (cfg.cardPassthrough && cfg.cardRe && cfg.cardRe.test(p) && m !== "GET") return fetch(req); // routed only for the card: everything else goes to the app untouched
      // Logged-in pages: add the Refer and earn card.
      if (m === "GET" && cfg.cardRe && cfg.cardRe.test(p)) {
        if (rewardsOff) return cfg.cardPassthrough ? await fetch(req) : await pass(); // rewards hidden: page served untouched
        const res = served = cfg.cardPassthrough ? await fetch(req) : await pass();
        if (cfg.cardViaScript) {
          if (res.status !== 200 || !/text\/html/.test(res.headers.get("content-type") || "") || !req.headers.get("cookie")) return res;
          const h = new Headers(res.headers); h.delete("content-length");
          return new HTMLRewriter().on("head", { element(e) { e.append('<script src="/signup/rf/card.js" defer></script>', { html: true }); } }).transform(new Response(res.body, { status: res.status, statusText: res.statusText, headers: h }));
        }
        const msg = rfCookie(req, "rf_msg");
        let out = await rfInjectCard(res, inner, req, env, ctx, cfg, msg || "");
        if (cfg.cardCookies && out.status === 200) { try { const ck = await cfg.cardCookies(req, env); if (ck && ck.length) out = rfWithCookies(out, ck); } catch (e) { console.error("rf cardCookies", e && e.message); } }
        if (msg) out = rfWithCookies(out, ["rf_msg=; Path=/; Max-Age=0; Secure; SameSite=Lax; HttpOnly"]);
        return out;
      }
    } catch (e) { console.error("referral layer", e && e.stack || e); if (served) return served; }
    return pass();
  };
  return out;
}

// ===== Startup Jobs USA site config (Dec 12, 2026) =====
var RF_SITE_CFG = {
  site: "startup-jobs-usa", brand: "Startup Jobs USA", accent: "#1d4ed8", // no gaId on purpose: this layer sends no server-side events to the site's GA4 property
  shareLine: "I get free email alerts for new US startup jobs from Startup Jobs USA. Free, no card needed:",
  adminToken: (env) => env.RF_ADMIN_TOKEN,
  signupPath: "/alerts", onlyRefLinks: true, noOg: true, formSelector: 'form[action="/api/alerts/subscribe"]',
  formPaths: ["/api/alerts/subscribe"],
  formSuccess: (res) => res.status === 303 && /\/alerts\/sent/.test(res.headers.get("location") || ""),
  useBanner: "create your job alert and confirm your email", useRule: "creates a job alert and confirms their email", useOwner: "creates a job alert and confirms their email",
  // Who is this visitor? A confirmed subscriber, proven by the (unguessable) manage link or confirm link, or the cookie the card sets from them.
  whoami: async (req, env) => {
    const u = new URL(req.url), path = u.pathname.replace(/\/+$/, "");
    const tok = u.searchParams.get("t") || rfCookie(req, "rf_mt") || "";
    const s = path === "/alerts/confirm" ? await rfSubscriberFor(env, "confirm", u.searchParams.get("t") || "") : await rfSubscriberFor(env, "manage", tok);
    return s && s.status === "active" ? String(s.email).toLowerCase() : null;
  },
  cardRe: /^\/alerts\/(manage|confirm)\/?$/,
  cardCookies: async (req, env) => {
    const u = new URL(req.url), t = u.searchParams.get("t") || ""; if (!t) return [];
    const s = await rfSubscriberFor(env, u.pathname.replace(/\/+$/, "") === "/alerts/confirm" ? "confirm" : "manage", t);
    return s && s.status === "active" && s.manage ? [rfCk("rf_mt", s.manage, 30)] : [];
  },
  // First use = the referred person clicked their confirmation link (a working inbox). Only runs while rewards are ON.
  onCardView: async (env, req, ctx, email) => {
    if (new URL(req.url).pathname.replace(/\/+$/, "") !== "/alerts/confirm") return;
    await rfMarkUsed(env, req, ctx, RF_SITE_CFG, email, "GET /alerts/confirm (email confirmed)", rfTestOpts(req, RF_SITE_CFG, env));
  },
};
export function withReferral(inner) { return wrapReferral(inner, RF_SITE_CFG); }
