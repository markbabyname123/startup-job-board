"""End-to-end test of the alerts feature against `wrangler dev --local --test-scheduled`.
Usage: BASE=http://localhost:8841 STATE=/tmp/alerts-state WRANGLER=/path/to/wrangler python3 scripts/test_alerts.py
Uses only dry-run mail (rows in D1 table dry_emails). Never sends real email."""
import os, re, json, time, subprocess, urllib.request, urllib.parse, urllib.error, html

BASE = os.environ.get("BASE", "http://localhost:8841")
STATE = os.environ.get("STATE", "/tmp/alerts-state")
W = os.environ.get("WRANGLER", "wrangler")
CFG = os.environ.get("CFG", "wrangler.test.toml")
REMOTE = os.environ.get("REMOTE") == "1"
fails = []

def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (" :: " + str(extra) if extra and not cond else ""))
    if not cond: fails.append(name)

def sql(q):
    args = [W, "d1", "execute", "DB", "--config", CFG, "--json", "--command", q]
    args += ["--remote"] if REMOTE else ["--local", "--persist-to", STATE]
    out = subprocess.run(args, capture_output=True, text=True, env={**os.environ, "HOME": "/home/box", "XDG_CONFIG_HOME": "/home/box/.config", "XDG_CACHE_HOME": "/tmp/cache"})
    try:
        j = json.loads(out.stdout)
        return j[0].get("results", [])
    except Exception:
        raise SystemExit("sql failed: " + out.stderr[-300:] + out.stdout[-300:])

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None
opener = urllib.request.build_opener(NoRedirect)

def req(method, path, data=None, headers=None, json_body=None):
    h = {"user-agent": "Mozilla/5.0 (alerts-test)"}; h.update(headers or {})
    body = None
    if json_body is not None:
        body = json.dumps(json_body).encode(); h["content-type"] = "application/json"
    elif data is not None:
        body = urllib.parse.urlencode(data, doseq=True).encode(); h["content-type"] = "application/x-www-form-urlencoded"
    r = urllib.request.Request(BASE + path, data=body, method=method, headers=h)
    try:
        with opener.open(r) as resp: return resp.status, resp.read().decode(), resp.headers
    except urllib.error.HTTPError as e:
        if e.code == 303 and (e.headers.get("location") or "").endswith("/alerts/sent"):
            return req("GET", "/alerts/sent")  # post-submit "Check your email" page
        return e.code, e.read().decode(), e.headers

def get_ts():
    s, b, _ = req("GET", "/alerts")
    return s, b, html.unescape(re.search(r'name="ts" value="([^"]+)"', b).group(1))

_ipn = [0]
def subscribe(email, ts, **kw):
    d = {"email": email, "ts": ts, "consent": "1", "website": ""}; d.update(kw)
    _ipn[0] += 1  # distinct client IP per call so the per-IP limiter does not interfere with functional tests
    hdr = {"origin": BASE}
    if not REMOTE: hdr["cf-connecting-ip"] = "203.0.113.%d" % _ipn[0]  # (Cloudflare's edge rejects spoofed client-IP headers)
    return req("POST", "/api/alerts/subscribe", data=d, headers=hdr)

def tick():
    s, b, _ = req("GET", "/__scheduled?cron=" + urllib.parse.quote("10,40 * * * *"))
    time.sleep(2.5)
    return s

def emails(where="1=1"):
    return sql("SELECT id,to_addr,subject,text_body,html_body,headers FROM dry_emails WHERE %s ORDER BY id" % where)

def sub(email):
    r = sql("SELECT * FROM subscribers WHERE email='%s'" % email)
    return r[0] if r else None

