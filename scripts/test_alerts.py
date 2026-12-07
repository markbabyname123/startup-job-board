#!/usr/bin/env python3
"""Local end-to-end test (see alerts_testlib.py for setup)."""
from alerts_testlib import *

print("== 1. form page")
s, b, ts = get_ts()
check("GET /alerts 200", s == 200)
check("form has email, keywords, category, seniority, workplace, location, honeypot; no consent checkbox",
      all(x in b for x in ['name="email"', 'name="keywords"', 'name="depts"', 'name="levels"', 'name="workplace"', 'name="locations"', 'name="website"']) and 'name="consent"' not in b and "You'll get new startup job emails. Unsubscribe anytime." in b)
check("privacy note + address placeholder shown", "USA only" in b and "MAILING ADDRESS PLACEHOLDER" in b)
check("noindex not set on form (indexable), no store cache", "no-store" in req("GET", "/alerts")[2].get("cache-control", ""))

print("== 2. bot defenses")
s, _, _ = subscribe("bot1@example.com", ts, website="http://spam")  # honeypot
check("honeypot returns generic 200", s == 200)
check("honeypot stores nothing", sub("bot1@example.com") is None)
s, _, _ = subscribe("fast@example.com", ts)  # too fast (<2.5s)
check("too-fast submit stores nothing", sub("fast@example.com") is None, s)
time.sleep(3)
s, b, _ = subscribe("bad-email", ts)
check("invalid email rejected with form (400)", s == 400 and "valid email" in b, s)
s, b, _ = req("POST", "/api/alerts/subscribe", data={"email": "x@example.com", "ts": "123.abc", "consent": "1"}, headers={"origin": BASE, "cf-connecting-ip": "203.0.113.200"})
check("forged timestamp rejected", s == 400, s)
s, b, _ = req("POST", "/api/alerts/subscribe", data={"email": "x@example.com", "ts": ts, "consent": "1"}, headers={"origin": "https://evil.example"})
check("cross-origin POST blocked (403)", s == 403, s)
s, b, _ = subscribe("noconsent@example.com", ts, consent="")
check("signup works with no consent field", s == 200 and sub("noconsent@example.com") and sub("noconsent@example.com")["status"] == "pending" and sub("noconsent@example.com").get("consent_kind") == "implied_submit", (s, sub("noconsent@example.com")))

print("== 3. signup + double opt-in")
email = "tester+one@example.com"
s, b, _ = subscribe(email, ts, keywords="engineer, <script>alert(1)</script>", depts=["Engineering", "Bogus"], levels=["Senior", "Staff"], workplace="Remote", locations="", include_remote="1")
check("subscribe 200 generic page", s == 200 and "Check your email" in b, s)
r = sub(email)
check("subscriber stored as pending", r and r["status"] == "pending")
check("criteria sanitized (no markup, bogus category dropped)", r and "<" not in r["keywords"] and "Bogus" not in r["depts"], r and (r["keywords"], r["depts"]))
em = emails("to_addr='%s'" % email)
check("exactly one confirmation email queued", len(em) == 1 and "Confirm" in em[0]["subject"], len(em))
link = re.search(r"/alerts/confirm\?t=[\w-]+", em[0]["text_body"]).group(0)
check("confirmation email has CAN-SPAM address + unsubscribe", "MAILING ADDRESS PLACEHOLDER" in em[0]["text_body"] and "/alerts/unsubscribe?t=" in em[0]["text_body"])
tick()
check("no digest while pending", len(emails("to_addr='%s' AND subject LIKE '%%new startup job%%'" % email)) == 0)
s, b, _ = req("GET", "/alerts/confirm?t=nope-nope-nope-nope-nope-nope")
check("bad confirm token 404", s == 404)
s, b, _ = req("GET", link)
check("confirm link activates", s == 200 and "subscribed" in b and sub(email)["status"] == "active")
s, b, _ = req("GET", link)
check("confirm link is idempotent", s == 200)

print("== 4. duplicate / existing signups do not reveal state and are rate limited")
time.sleep(0.5)
s, b, ts2 = get_ts(); time.sleep(3)
s, b, _ = subscribe(email, ts2)
check("re-signup of active address gets same generic page", s == 200 and "Check your email" in b)
em2 = emails("to_addr='%s'" % email)
check("active address gets manage email, not a second confirmation", len(em2) == 2 and "Your Startup Jobs USA job alert" in em2[1]["subject"], [e["subject"] for e in em2])
check("row still active", sub(email)["status"] == "active")

print("== 5. matching on real current jobs")
# Backdate confirmation so the real feed (jobs first seen today) counts as new since subscription.
sql("UPDATE subscribers SET confirmed_at='2026-11-01T00:00:00.000Z' WHERE email='%s'" % email)
tick()
dig = emails("to_addr='%s' AND subject LIKE '%%new startup job%%'" % email)
check("one digest queued", len(dig) == 1, len(dig))
feed = json.load(open("/tmp/alertfeed.json"))["jobs"]
expected = [j for j in feed if j["dept"] == "Engineering" and j["level"] in ("Senior", "Staff") and j["workplace"] == "Remote" and re.search(r"(?<![a-z0-9])engineer", (j["title"] + " " + j["company"]).lower())]
n = int(re.match(r"(\d+) new", dig[0]["subject"]).group(1))
check("digest job count equals independently computed matches (%d)" % len(expected), n == len(expected), (n, len(expected)))
urls = re.findall(r"https://startupjobsusa.com/jobs/[^\s]+", dig[0]["text_body"])
check("digest links to job pages, max 20 listed", 0 < len(urls) <= 20)
bymap = {"%s/%s" % (j["companySlug"], j["slug"]): j for j in feed}
urls_ok = all(u.split("/jobs/")[1] in {"%s/%s" % (urllib.parse.quote(j["companySlug"]), urllib.parse.quote(j["slug"])) for j in expected} for u in urls)
check("every listed job url is one of the independently computed matches", urls_ok)
check("digest has one-click unsubscribe + manage + address", "/alerts/unsubscribe?t=" in dig[0]["text_body"] and "/alerts/manage?t=" in dig[0]["text_body"] and "MAILING ADDRESS PLACEHOLDER" in dig[0]["text_body"])
hd = json.loads(dig[0]["headers"])
check("List-Unsubscribe + One-Click headers present", "List-Unsubscribe" in hd and hd.get("List-Unsubscribe-Post") == "List-Unsubscribe=One-Click")
check("digest has no dollar signs or links other than site links", "$" not in dig[0]["text_body"] and all(u.startswith("https://startupjobsusa.com/") for u in re.findall(r"https?://[^\s\"'<>]+", dig[0]["text_body"])))
sent_n = sql("SELECT COUNT(*) c FROM sent WHERE sub_id=%d" % sub(email)["id"])[0]["c"]
check("all matched jobs recorded as sent", sent_n == len(expected), (sent_n, len(expected)))
tick()
check("second run same day sends nothing", len(emails("to_addr='%s' AND subject LIKE '%%new startup job%%'" % email)) == 1)
sql("UPDATE subscribers SET last_sent_day=NULL, last_feed_at=NULL WHERE email='%s'" % email)
tick()
check("even when due again, already-sent jobs are never repeated", len(emails("to_addr='%s' AND subject LIKE '%%new startup job%%'" % email)) == 1)

print("== 6. strict baseline: only jobs after confirmation")
e2 = "tester+two@example.com"
s, b, ts3 = get_ts(); time.sleep(3)
subscribe(e2, ts3, keywords="", workplace="any")
l2 = re.search(r"/alerts/confirm\?t=[\w-]+", emails("to_addr='%s'" % e2)[0]["text_body"]).group(0)
req("GET", l2)
tick()
check("new subscriber gets nothing for jobs that pre-date confirmation", len(emails("to_addr='%s' AND subject LIKE '%%new startup job%%'" % e2)) == 0)
sql("UPDATE subscribers SET confirmed_at='2026-11-01T00:00:00.000Z', last_feed_at=NULL WHERE email='%s'" % e2)
tick()
d2 = emails("to_addr='%s' AND subject LIKE '%%new startup job%%'" % e2)
n2 = int(re.match(r"(\d+) new", d2[0]["subject"]).group(1)) if d2 else 0
check("all-jobs alert lists 20 jobs and says how many more", len(d2) == 1 and len(re.findall(r"https://startupjobsusa.com/jobs/", d2[0]["text_body"])) == 20 and ("...and %d more" % (n2 - 20)) in d2[0]["text_body"], n2)

print("== 7. location + remote rule")
e3 = "tester+three@example.com"
s, b, ts4 = get_ts(); time.sleep(3)
subscribe(e3, ts4, locations="San Francisco, NY", include_remote="")
l3 = re.search(r"/alerts/confirm\?t=[\w-]+", emails("to_addr='%s'" % e3)[0]["text_body"]).group(0); req("GET", l3)
sql("UPDATE subscribers SET confirmed_at='2026-11-01T00:00:00.000Z' WHERE email='%s'" % e3)
tick()
d3 = emails("to_addr='%s' AND subject LIKE '%%new startup job%%'" % e3)
exp3 = [j for j in feed if re.search(r"(?<![a-z0-9])san francisco(?![a-z0-9])|(?<![a-z0-9])ny(?![a-z0-9])", j["location"].lower())]
if d3:
    n3 = int(re.match(r"(\d+) new", d3[0]["subject"]).group(1))
    check("location-only alert matches independent count (%d)" % len(exp3), n3 == len(exp3), (n3, len(exp3)))
else:
    check("location-only alert has no match and independent count is 0", len(exp3) == 0, len(exp3))

print("== 8. unsubscribe")
um = re.search(r"/alerts/unsubscribe\?t=[\w.-]+", dig[0]["text_body"]).group(0)
s, b, _ = req("GET", "/alerts/manage?t=" + um.split("t=")[1])
check("manage page renders prefilled criteria", s == 200 and "engineer" in b and 'value="Staff" checked' in b, s)
s, b, _ = req("POST", "/api/alerts/update", data={"t": um.split("t=")[1], "keywords": "python", "depts": ["Data"], "workplace": "any"}, headers={"origin": BASE})
check("manage update saves", s == 200 and "Saved" in b and json.loads(sub(email)["keywords"]) == ["python"], s)
s, b, _ = req("GET", "/alerts/unsubscribe?t=" + "1.deadbeefdeadbeefdeadbeefdeadbeef")
check("forged unsubscribe token 404", s == 404)
s, b, _ = req("POST", um, data={"List-Unsubscribe": "One-Click"})
check("RFC 8058 one-click POST unsubscribes (no origin/cookies)", s == 200 and sub(email)["status"] == "unsubscribed", s)
r = sub(email)
check("unsubscribed row keeps only suppression data", r["keywords"] == "[]" and r["status"] == "unsubscribed")
sql("UPDATE subscribers SET last_feed_at=NULL, last_sent_day=NULL WHERE email='%s'" % email)
before = len(emails("to_addr='%s'" % email)); tick()
check("no email after unsubscribe", len(emails("to_addr='%s'" % email)) == before)
s, b, _ = req("GET", um)
check("GET unsubscribe link works one click", s == 200 and "unsubscribed" in b.lower())
s, b, _ = req("GET", "/alerts/manage?t=" + um.split("t=")[1])
check("manage after unsubscribe says no active alert", "No active alert" in b)

print("== 9. delete my data")
mt = re.search(r"/alerts/manage\?t=([\w.-]+)", d2[0]["text_body"]).group(1)
s, b, _ = req("POST", "/api/alerts/delete", data={"t": mt}, headers={"origin": BASE})
check("delete removes subscriber row and sent history", s == 200 and sub(e2) is None and sql("SELECT COUNT(*) c FROM sent WHERE sub_id NOT IN (SELECT id FROM subscribers)")[0]["c"] == 0, s)

print("== 10. rate limiting")
codes = []
for i in range(9):
    s, b, t5 = get_ts()
    time.sleep(0.1)
for i in range(9):
    s, b, _ = req("POST", "/api/alerts/subscribe", data={"email": "rl%d@example.com" % i, "ts": t5, "consent": "1"}, headers={"origin": BASE, "cf-connecting-ip": "198.51.100.77"})
    codes.append(s)
check("per-IP rate limit kicks in (429 seen)", 429 in codes, codes)


print("== 11. site still works")
for p in ["/", "/companies", "/snapshot.json"]:
    s, _, _ = req("GET", p)
    print("   ", p, s)
print("\nFAILED: %s" % fails if fails else "\nALL PASSED")
raise SystemExit(1 if fails else 0)
