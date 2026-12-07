// Pluggable email sender for Startup Jobs USA alerts.
// MAIL_MODE: "dryrun" (default, writes would-be emails to the D1 table dry_emails),
//            "resend" (needs secret RESEND_API_KEY), "brevo" (needs secret BREVO_API_KEY).
// Interface: sender.sendMany(messages) -> Promise<Array<{ok:boolean, id?:string, error?:string}>>
// message: { to, subject, text, html, headers }
// Errors never include recipient addresses or provider response bodies (no PII in logs).

function nowIso() { return new Date().toISOString(); }

export function mailMode(env) {
  const m = String(env.MAIL_MODE || "dryrun").toLowerCase();
  return m === "resend" || m === "brevo" ? m : "dryrun";
}

export function fromAddress(env) {
  return env.MAIL_FROM || "Startup Jobs USA Alerts <alerts@startupjobsusa.com>";
}

function parseFrom(from) {
  const m = /^(.*)<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1].trim().replace(/^"|"$/g, ""), email: m[2].trim() } : { name: "", email: from.trim() };
}

function dryrunSender(env) {
  return {
    mode: "dryrun",
    async sendMany(messages) {
      const stmts = messages.map((m) => env.DB.prepare(
        "INSERT INTO dry_emails (created_at,to_addr,subject,text_body,html_body,headers) VALUES (?,?,?,?,?,?)"
      ).bind(nowIso(), m.to, m.subject, m.text, m.html, JSON.stringify(m.headers || {})));
      if (stmts.length) await env.DB.batch(stmts);
      return messages.map(() => ({ ok: true, id: "dryrun" }));
    },
  };
}

function resendSender(env) {
  return {
    mode: "resend",
    async sendMany(messages) {
      if (!env.RESEND_API_KEY) return messages.map(() => ({ ok: false, error: "no_key" }));
      const out = [];
      for (let i = 0; i < messages.length; i += 100) {
        const chunk = messages.slice(i, i + 100);
        const payload = chunk.map((m) => ({
          from: fromAddress(env), to: [m.to], subject: m.subject, html: m.html, text: m.text, headers: m.headers || {},
        }));
        try {
          const res = await fetch("https://api.resend.com/emails/batch", {
            method: "POST",
            headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json", "x-batch-validation": "permissive" },
            body: JSON.stringify(payload),
          });
          if (!res.ok) { chunk.forEach(() => out.push({ ok: false, error: "http_" + res.status })); continue; }
          const body = await res.json();
          const ids = (body && body.data) || [];
          const errs = (body && body.errors) || [];
          const errIdx = new Set(errs.map((e) => e.index));
          let k = 0;
          chunk.forEach((_, idx) => {
            if (errIdx.has(idx)) out.push({ ok: false, error: "rejected" });
            else out.push({ ok: true, id: (ids[k++] || {}).id || "" });
          });
        } catch (e) {
          chunk.forEach(() => out.push({ ok: false, error: "network" }));
        }
      }
      return out;
    },
  };
}

function brevoSender(env) {
  return {
    mode: "brevo",
    async sendMany(messages) {
      if (!env.BREVO_API_KEY) return messages.map(() => ({ ok: false, error: "no_key" }));
      const from = parseFrom(fromAddress(env));
      const out = [];
      for (const m of messages) {
        try {
          const res = await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify({
              sender: { name: from.name || undefined, email: from.email },
              to: [{ email: m.to }], subject: m.subject, htmlContent: m.html, textContent: m.text, headers: m.headers || {},
            }),
          });
          if (!res.ok) { out.push({ ok: false, error: "http_" + res.status }); continue; }
          const body = await res.json().catch(() => ({}));
          out.push({ ok: true, id: body.messageId || "" });
        } catch (e) {
          out.push({ ok: false, error: "network" });
        }
      }
      return out;
    },
  };
}

export function getSender(env) {
  const m = mailMode(env);
  if (m === "resend") return resendSender(env);
  if (m === "brevo") return brevoSender(env);
  return dryrunSender(env);
}

// Daily budget so we stay inside provider free limits (Resend free: 100/day, Brevo free: 300/day).
export async function budgetLeft(env, reserve = 0) {
  const cap = parseInt(env.MAIL_DAILY_CAP || "90", 10);
  const day = new Date().toISOString().slice(0, 10);
  const row = await env.DB.prepare("SELECT v FROM meta WHERE k=?").bind("sent:" + day).first();
  const used = row ? parseInt(row.v, 10) : 0;
  return Math.max(0, cap - reserve - used);
}

export async function addBudget(env, n) {
  if (!n) return;
  const day = new Date().toISOString().slice(0, 10);
  await env.DB.prepare(
    "INSERT INTO meta (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(v AS INTEGER) + ? AS TEXT)"
  ).bind("sent:" + day, String(n), n).run();
}
