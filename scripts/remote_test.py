#!/usr/bin/env python3
"""Preview-Worker test: HTTP flows run now; matching is verified by the real Cloudflare cron (10,40 * * * *).
BASE=https://startboard-alerts-preview.<acct>.workers.dev REMOTE=1 CFG=wrangler.preview.toml python3 scripts/remote_test.py
Phase 1 (default) creates + confirms subscribers; phase 2 (PHASE=2) checks results after the cron has run."""
import os, sys
from alerts_testlib import *
phase = os.environ.get("PHASE", "1")
feed = json.load(open("/tmp/alertfeed.json"))["jobs"]
E1, E2 = "remote+one@example.com", "remote+two@example.com"
if phase == "1":
    sql("DELETE FROM subscribers"); sql("DELETE FROM dry_emails"); sql("DELETE FROM sent")
    s, b, ts = get_ts(); check("preview /alerts 200", s == 200)
    time.sleep(3)
    s, b, _ = subscribe(E1, ts, keywords="engineer", depts=["Engineering"], levels=["Senior", "Staff"], workplace="Remote")
    check("signup ok", s == 200 and "Check your email" in b, s)
    time.sleep(1); s, b, ts2 = get_ts(); time.sleep(3)
    subscribe(E2, ts2, keywords="designer", workplace="any")
    for e in (E1, E2):
        em = emails("to_addr='%s'" % e)
        check("confirmation mail queued for " + e.split("@")[0], len(em) == 1)
        link = re.search(r"/alerts/confirm\?t=[\w-]+", em[0]["text_body"]).group(0)
        s, b, _ = req("GET", link); check("confirm works", s == 200 and sub(e)["status"] == "active")
    sql("UPDATE subscribers SET confirmed_at='2026-11-01T00:00:00.000Z'")
    # per-email limit (the box egress rotates client IPs, so the per-IP limiter is covered by the local test)
    s, b, t5 = get_ts(); time.sleep(3)
    for i in range(5):
        subscribe("flood@example.com", t5)
    check("per-email limit: at most 3 confirmation emails for one address in a day", len(emails("to_addr='flood@example.com'")) == 3, len(emails("to_addr='flood@example.com'")))
    for p in ["/", "/alerts/manage?t=bad", "/alerts/unsubscribe?t=bad"]:
        s, _, _ = req("GET", p); print("   ", p, s)
else:
    d1 = emails("to_addr='%s' AND subject LIKE '%%new startup job%%'" % E1)
    exp = [j for j in feed if j["dept"] == "Engineering" and j["level"] in ("Senior", "Staff") and j["workplace"] == "Remote" and re.search(r"(?<![a-z0-9])engineer", (j["title"] + " " + j["company"]).lower())]
    check("cron sent exactly one digest to subscriber 1", len(d1) == 1, len(d1))
    if d1:
        n = int(re.match(r"(\d+) new", d1[0]["subject"]).group(1)); check("digest count equals independent match count (%d)" % len(exp), n == len(exp), (n, len(exp)))
    exp2 = [j for j in feed if re.search(r"(?<![a-z0-9])designer", (j["title"] + " " + j["company"]).lower())]
    d2 = emails("to_addr='%s' AND subject LIKE '%%new startup job%%'" % E2)
    check("subscriber 2 digest matches independent count (%d)" % len(exp2), (len(d2) == 1 and int(re.match(r"(\d+) new", d2[0]["subject"]).group(1)) == len(exp2)) or (not d2 and not exp2))
    # unsubscribe + delete
    if d1:
        um = re.search(r"/alerts/unsubscribe\?t=[\w.-]+", d1[0]["text_body"]).group(0)
        s, b, _ = req("POST", um, data={"List-Unsubscribe": "One-Click"}); check("one-click unsubscribe on preview", s == 200 and sub(E1)["status"] == "unsubscribed")
    print("rows sent:", sql("SELECT COUNT(*) c FROM sent")[0]["c"])
print("\nFAILED: %s" % fails if fails else "\nALL PASSED")
