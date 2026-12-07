// Unit test of the provider senders with a stubbed fetch (no network, no keys).
import { getSender, mailMode } from "../src/mail.js";
import assert from "node:assert/strict";
const calls = [];
globalThis.fetch = async (url, init) => {
  calls.push({ url, init });
  if (url.includes("resend")) return new Response(JSON.stringify({ data: [{ id: "r1" }, { id: "r2" }] }), { status: 200 });
  return new Response(JSON.stringify({ messageId: "<b1>" }), { status: 201 });
};
const msgs = [
  { to: "a@example.com", subject: "S1", text: "t", html: "<p>h</p>", headers: { "List-Unsubscribe": "<https://x/u>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } },
  { to: "b@example.com", subject: "S2", text: "t", html: "<p>h</p>", headers: {} },
];
let r = await getSender({ MAIL_MODE: "resend", RESEND_API_KEY: "test_key_placeholder" }).sendMany(msgs);
assert.equal(calls.length, 1); assert.equal(calls[0].url, "https://api.resend.com/emails/batch");
const body = JSON.parse(calls[0].init.body);
assert.equal(body.length, 2); assert.equal(body[0].from, "Startup Jobs USA Alerts <alerts@startupjobsusa.com>"); assert.deepEqual(body[0].to, ["a@example.com"]);
assert.equal(body[0].headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
assert.deepEqual(r.map((x) => x.ok), [true, true]);
calls.length = 0;
r = await getSender({ MAIL_MODE: "brevo", BREVO_API_KEY: "test_key_placeholder" }).sendMany(msgs);
assert.equal(calls.length, 2); assert.equal(calls[0].url, "https://api.brevo.com/v3/smtp/email");
const b0 = JSON.parse(calls[0].init.body); assert.equal(b0.sender.email, "alerts@startupjobsusa.com"); assert.equal(b0.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
assert.deepEqual(r.map((x) => x.ok), [true, true]);
// missing key fails closed, without throwing
r = await getSender({ MAIL_MODE: "resend" }).sendMany(msgs); assert.deepEqual(r.map((x) => x.ok), [false, false]);
assert.equal(mailMode({}), "dryrun"); assert.equal(mailMode({ MAIL_MODE: "bogus" }), "dryrun");
// HTTP error does not leak recipient or body
globalThis.fetch = async () => new Response("bad a@example.com", { status: 422 });
r = await getSender({ MAIL_MODE: "resend", RESEND_API_KEY: "k" }).sendMany(msgs); assert.ok(r.every((x) => !x.ok && !JSON.stringify(x).includes("example.com")));
console.log("mail unit tests passed");
