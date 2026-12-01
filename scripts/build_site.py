#!/usr/bin/env python3
"""Build the public Startboard site from the original standalone HTML."""
from __future__ import annotations

import json
import re
import ssl
import time
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path("/workspace/startup-job-board")
ORIGINAL = ROOT / "original" / "startboard-index.html"
PUBLIC = ROOT / "public"
LIVE_URL = "https://startup-job-board.daniel-c52.workers.dev"

UA = "StartboardUSA/1.0 (job board; public ATS feeds; contact: daniel@drvstaffing.com)"

FEEDS = [
    {"type": "greenhouse", "token": "stripe", "company": "Stripe"},
    {"type": "ashby", "token": "notion", "company": "Notion"},
    {"type": "greenhouse", "token": "airtable", "company": "Airtable"},
    {"type": "greenhouse", "token": "discord", "company": "Discord"},
    {"type": "ashby", "token": "openai", "company": "OpenAI"},
    {"type": "greenhouse", "token": "anthropic", "company": "Anthropic"},
    {"type": "ashby", "token": "ramp", "company": "Ramp"},
    {"type": "ashby", "token": "linear", "company": "Linear"},
    {"type": "ashby", "token": "perplexity", "company": "Perplexity"},
    {"type": "ashby", "token": "harvey", "company": "Harvey"},
    {"type": "greenhouse", "token": "mercury", "company": "Mercury"},
    {"type": "greenhouse", "token": "gusto", "company": "Gusto"},
]

US_STATES = {
    "alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut",
    "delaware", "florida", "georgia", "hawaii", "idaho", "illinois", "indiana", "iowa",
    "kansas", "kentucky", "louisiana", "maine", "maryland", "massachusetts", "michigan",
    "minnesota", "mississippi", "missouri", "montana", "nebraska", "nevada",
    "new hampshire", "new jersey", "new mexico", "new york", "north carolina",
    "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island",
    "south carolina", "south dakota", "tennessee", "texas", "utah", "vermont",
    "virginia", "washington", "west virginia", "wisconsin", "wyoming", "district of columbia",
}
US_STATE_ABBR = {
    "al", "ak", "az", "ar", "ca", "co", "ct", "de", "fl", "ga", "hi", "id", "il", "in",
    "ia", "ks", "ky", "la", "me", "md", "ma", "mi", "mn", "ms", "mo", "mt", "ne", "nv",
    "nh", "nj", "nm", "ny", "nc", "nd", "oh", "ok", "or", "pa", "ri", "sc", "sd", "tn",
    "tx", "ut", "vt", "va", "wa", "wv", "wi", "wy", "dc",
}
US_CITIES = {
    "new york", "nyc", "brooklyn", "manhattan", "queens", "bronx", "staten island",
    "san francisco", "sf", "bay area", "silicon valley", "oakland", "berkeley",
    "palo alto", "mountain view", "sunnyvale", "cupertino", "menlo park", "redwood city",
    "san jose", "san diego", "los angeles", "santa monica", "pasadena", "irvine",
    "seattle", "bellevue", "redmond", "kirkland", "chicago", "austin", "dallas",
    "houston", "boston", "cambridge", "denver", "boulder", "miami", "atlanta",
    "washington", "washington dc", "arlington", "alexandria", "mclean", "reston",
    "philadelphia", "phoenix", "minneapolis", "detroit", "portland", "pittsburgh",
    "nashville", "raleigh", "durham", "charlotte", "tampa", "orlando", "columbus",
    "salt lake", "salt lake city", "ann arbor", "ithaca", "princeton", "hartford",
    "providence", "baltimore", "cincinnati", "cleveland", "milwaukee", "kansas city",
    "st. louis", "st louis", "indianapolis", "jacksonville", "sacramento", "las vegas",
}
NON_US = [
    "dublin", "ireland", "london", "united kingdom", "england", "scotland", "wales",
    "singapore", "bengaluru", "bangalore", "hyderabad", "mumbai", "india", "chennai",
    "pune", "gurgaon", "gurugram", "noida", "toronto", "vancouver", "montreal", "canada",
    "mexico city", "mexico", "tokyo", "japan", "osaka", "sydney", "melbourne", "australia",
    "berlin", "munich", "germany", "paris", "france", "amsterdam", "netherlands",
    "europe", "european union", "emea", "apac", "latam", "hong kong", "china", "beijing",
    "shanghai", "shenzhen", "seoul", "korea", "brazil", "sao paulo", "são paulo",
    "tel aviv", "israel", "zurich", "switzerland", "barcelona", "madrid", "spain",
    "lisbon", "portugal", "warsaw", "poland", "stockholm", "sweden", "oslo", "norway",
    "copenhagen", "denmark", "helsinki", "finland", "dubai", "uae", "abu dhabi",
    "kenya", "nigeria", "philippines", "manila", "vietnam", "indonesia", "malaysia",
    "taiwan", "taipei", "thailand", "bangkok", "argentina", "colombia", "chile",
    "prague", "czech", "vienna", "austria", "brussels", "belgium", "milan", "italy",
    "rome", "bucharest", "romania", "budapest", "hungary", "athens", "greece",
    "auckland", "new zealand", "cape town", "south africa", "johannesburg",
]
US_COUNTRIES = {"us", "usa", "u.s.", "u.s.a.", "u.s", "u.s.a", "united states", "united states of america", "america"}


def loc_text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, dict):
        for k in ("name", "locationName", "location"):
            if value.get(k):
                return loc_text(value.get(k))
        addr = value.get("postalAddress") or value.get("address") or {}
        if isinstance(addr, dict):
            parts = [addr.get(k) for k in ("addressLocality", "addressRegion", "addressCountry") if addr.get(k)]
            if parts:
                return ", ".join(str(p) for p in parts)
        return ""
    return str(value).strip()


def country_of(job: dict, feed_type: str) -> str:
    if feed_type == "ashby":
        addr = job.get("address") or {}
        if isinstance(addr, dict):
            pa = addr.get("postalAddress") or {}
            if isinstance(pa, dict) and pa.get("addressCountry"):
                return str(pa.get("addressCountry")).strip()
    return ""


def has_us_marker(s: str) -> bool:
    s = s.lower()
    if re.search(r"\b(usa|u\.s\.a\.?|u\.s\.|united states)\b", s):
        return True
    if re.search(r"\bus-remote\b|\bremote[^\w]{0,5}us\b|\bus[^\w]{0,5}remote\b", s):
        return True
    if re.search(r"(^|[^a-z])us([^a-z]|$)", s) and not re.search(r"\busv?i\b", s):
        # bare "US" but not "bus"
        if re.search(r"(^|[,/|(]|\s)us($|[,/|)]|\s)", s):
            return True
    return False


def has_us_place(s: str) -> bool:
    s = s.lower()
    for name in US_STATES | US_CITIES:
        if re.search(r"(^|[^a-z])" + re.escape(name) + r"([^a-z]|$)", s):
            return True
    # state abbreviations only with a boundary like ", CA" or " CA " or "CA," or "(CA)"
    for ab in US_STATE_ABBR:
        if re.search(r"[,(/|\s]" + ab + r"(\.|,|\)|/|\s|$)", s):
            return True
    return False


def has_non_us(s: str) -> bool:
    s = s.lower()
    # avoid treating "in" (Indiana) etc as countries; NON_US are full names
    # special: "uk" needs boundaries
    for name in NON_US:
        if name == "uk":
            if re.search(r"(^|[^a-z])uk([^a-z]|$)", s):
                return True
        elif re.search(r"(^|[^a-z])" + re.escape(name) + r"([^a-z]|$)", s):
            return True
    return False


def is_us_job(location: str, country: str = "", is_remote: bool = False) -> bool:
    c = (country or "").strip().lower()
    s = (location or "").strip()
    if c:
        # Ashby sometimes uses "United States", "US", or "European Union"
        if c in US_COUNTRIES or c.startswith("united states"):
            return True
        if c not in {"remote", "worldwide", "global", "anywhere"} and c not in US_COUNTRIES:
            # still allow if the location text also offers the US
            if has_us_marker(s) or has_us_place(s):
                return True
            return False
    if has_us_marker(s) or has_us_place(s):
        return True
    if has_non_us(s):
        return False
    if is_remote or re.search(r"\b(remote|anywhere|distributed|work from home)\b", s, re.I):
        # Remote with no foreign country tag: include (these employers are US companies)
        return True
    return False


def feed_url(f: dict) -> str:
    if f["type"] == "greenhouse":
        return f"https://boards-api.greenhouse.io/v1/boards/{f['token']}/jobs"
    return f"https://api.ashbyhq.com/posting-api/job-board/{f['token']}"


def http_get_json(url: str, timeout: int = 45):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        raw = resp.read()
        return json.loads(raw.decode("utf-8", "replace")), len(raw), resp.status


def norm_dept(s: str, title: str = "") -> str:
    t = f"{s} {title}".lower()
    if any(k in t for k in ("engineer", "engineering", "technical", "research", "scientist", "developer", "sre", "security", "infrastructure", "devops")):
        return "Engineering"
    if "design" in t:
        return "Design"
    if "product" in t:
        return "Product"
    if any(k in t for k in ("sales", "account executive", "account manager", "business development", "go-to-market", "gtm")):
        return "Sales"
    if any(k in t for k in ("market", "content", "brand", "communications", "growth")):
        return "Marketing"
    if any(k in t for k in ("data scientist", "data engineer", "analytics", "analyst")):
        return "Data"
    return "Operations"


def norm_level(title: str) -> str:
    t = title.lower()
    if any(k in t for k in ("director", "vp ", "vice president", "head of", "chief ", "principal")):
        return "Director+"
    if "staff" in t or "distinguished" in t:
        return "Staff"
    if "senior" in t or "sr." in t or t.startswith("sr "):
        return "Senior"
    if any(k in t for k in ("intern", "apprentice", "university", "campus", "new grad")):
        return "Intern / New grad"
    if "junior" in t or "jr." in t or "associate" in t:
        return "Junior"
    return "Mid"


def days_ago(iso: str | None) -> int:
    if not iso:
        return 0
    try:
        iso = iso.replace("Z", "+00:00")
        # handle "2026-11-20T11:58:13-05:00"
        dt = datetime.fromisoformat(iso)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        delta = datetime.now(timezone.utc) - dt.astimezone(timezone.utc)
        return max(0, int(delta.total_seconds() // 86400))
    except Exception:
        return 0


def workplace_of(job: dict, location: str, feed_type: str) -> str:
    if feed_type == "ashby":
        wt = str(job.get("workplaceType") or "")
        if wt.lower() == "remote" or job.get("isRemote") is True:
            return "Remote"
        if wt.lower() == "hybrid":
            return "Hybrid"
        if wt.lower() in {"onsite", "on-site", "office"}:
            return "On-site"
    if re.search(r"\bremote\b", location, re.I):
        return "Remote"
    if re.search(r"\bhybrid\b", location, re.I):
        return "Hybrid"
    return "Hybrid" if not location else "On-site"


def parse_job(f: dict, r: dict) -> dict | None:
    title = (r.get("title") or "").strip()
    if not title:
        return None
    if f["type"] == "ashby" and r.get("isListed") is False:
        return None
    if f["type"] == "greenhouse":
        loc = loc_text(r.get("location"))
        country = ""
        apply = r.get("absolute_url") or ""
        dept_raw = ""
        depts = r.get("departments") or []
        if depts and isinstance(depts, list) and isinstance(depts[0], dict):
            dept_raw = depts[0].get("name") or ""
        published = r.get("first_published") or r.get("updated_at")
        is_remote = bool(re.search(r"remote", loc, re.I))
    else:
        loc = loc_text(r.get("locationName") or r.get("location"))
        country = country_of(r, "ashby")
        apply = r.get("jobUrl") or r.get("applyUrl") or ""
        dept_raw = r.get("department") or r.get("departmentName") or r.get("team") or ""
        published = r.get("publishedAt")
        is_remote = bool(r.get("isRemote")) or str(r.get("workplaceType") or "").lower() == "remote"
    if not is_us_job(loc, country, is_remote):
        return None
    # Prefer a clear location label
    label = loc or ("Remote — U.S." if is_remote else "United States")
    if country and country.lower() not in {"", "remote"} and country.lower() not in (label.lower(),):
        # don't append EU etc.; only append if US
        if country.lower() in US_COUNTRIES and "u.s" not in label.lower() and "united states" not in label.lower() and not has_us_marker(label):
            label = f"{label}, U.S." if label else "United States"
    desc_plain = (r.get("descriptionPlain") or "")
    desc = re.sub(r"\s+", " ", desc_plain).strip()[:280]
    if desc:
        desc = desc + ("…" if len(desc_plain) > 280 else "")
    else:
        desc = f"Live from {f['company']}'s official hiring feed. Open the role to read the full description and apply on the company's own careers site."
    return {
        "title": title,
        "company": f["company"],
        "location": label,
        "workplace": workplace_of(r, label, f["type"]),
        "type": "Full-time",
        "dept": norm_dept(str(dept_raw), title),
        "level": norm_level(title),
        "salMin": None,
        "salMax": None,
        "days": days_ago(published),
        "isNew": days_ago(published) <= 7,
        "featured": False,
        "skills": [],
        "desc": desc,
        "applyUrl": apply,
    }


def fetch_all(per_company: int = 40) -> tuple[list[dict], dict]:
    report = {}
    jobs = []
    for f in FEEDS:
        url = feed_url(f)
        t0 = time.time()
        status = "ok"
        n_raw = 0
        n_us = 0
        err = ""
        size = 0
        try:
            data, size, code = http_get_json(url)
            if code != 200:
                status = f"http {code}"
                data = {}
            raw = data.get("jobs") if isinstance(data, dict) else []
            if not isinstance(raw, list):
                raw = []
            n_raw = len(raw)
            kept = []
            for r in raw:
                j = parse_job(f, r)
                if j:
                    kept.append(j)
            n_us = len(kept)
            # Prefer newer jobs in the snapshot
            kept.sort(key=lambda x: x["days"])
            jobs.extend(kept[:per_company])
        except Exception as e:
            status = "error"
            err = type(e).__name__ + ": " + str(e)[:160]
        report[f["company"]] = {
            "type": f["type"],
            "token": f["token"],
            "status": status,
            "bytes": size,
            "raw": n_raw,
            "us_kept": n_us,
            "seconds": round(time.time() - t0, 2),
            "error": err,
        }
        print(f"{f['company']:12} {status:8} raw={n_raw:4} us={n_us:4} bytes={size} t={report[f['company']]['seconds']}s {err}")
    return jobs, report


def js_string(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


def jobs_to_js(jobs: list[dict]) -> str:
    lines = ["var JOBS = ["]
    for i, j in enumerate(jobs, start=1):
        obj = {
            "id": i,
            "title": j["title"],
            "company": j["company"],
            "location": j["location"],
            "workplace": j["workplace"],
            "type": j["type"],
            "dept": j["dept"],
            "level": j["level"],
            "salMin": None,
            "salMax": None,
            "days": j["days"],
            "isNew": bool(j["isNew"]),
            "featured": False,
            "skills": [],
            "desc": j["desc"],
            "applyUrl": j.get("applyUrl") or "",
        }
        # compact but valid JS object (json is fine for these values)
        lines.append("  " + json.dumps(obj, ensure_ascii=False) + ",")
    lines.append("];")
    return "\n".join(lines)


NEW_JS_HELPERS = r'''
function applyLink(j){
  if(j && j.applyUrl) return j.applyUrl;
  return co(j.company).careers;
}
function nowEtLabel(){
  try{
    var stamp = new Date();
    var label = stamp.toLocaleDateString("en-US",{timeZone:"America/New_York",month:"short",day:"numeric",year:"numeric"})
      + " · " + stamp.toLocaleTimeString("en-US",{timeZone:"America/New_York",hour:"numeric",minute:"2-digit"});
    return label + " ET";
  }catch(e){
    var stamp = new Date();
    return stamp.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}) + " · " + stamp.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
  }
}
'''

# US filter + fixed feeds + improved sync, inserted as a replacement for FEEDS through tryLiveSync
NEW_SYNC = r'''
var FEEDS = [
  {type:"greenhouse", token:"stripe", company:"Stripe"},
  {type:"ashby", token:"notion", company:"Notion"},
  {type:"greenhouse", token:"airtable", company:"Airtable"},
  {type:"greenhouse", token:"discord", company:"Discord"},
  {type:"ashby", token:"openai", company:"OpenAI"},
  {type:"greenhouse", token:"anthropic", company:"Anthropic"},
  {type:"ashby", token:"ramp", company:"Ramp"},
  {type:"ashby", token:"linear", company:"Linear"},
  {type:"ashby", token:"perplexity", company:"Perplexity"},
  {type:"ashby", token:"harvey", company:"Harvey"},
  {type:"greenhouse", token:"mercury", company:"Mercury"},
  {type:"greenhouse", token:"gusto", company:"Gusto"}
];
var US_STATES = ["alabama","alaska","arizona","arkansas","california","colorado","connecticut","delaware","florida","georgia","hawaii","idaho","illinois","indiana","iowa","kansas","kentucky","louisiana","maine","maryland","massachusetts","michigan","minnesota","mississippi","missouri","montana","nebraska","nevada","new hampshire","new jersey","new mexico","new york","north carolina","north dakota","ohio","oklahoma","oregon","pennsylvania","rhode island","south carolina","south dakota","tennessee","texas","utah","vermont","virginia","washington","west virginia","wisconsin","wyoming","district of columbia"];
var US_ABBR = ["al","ak","az","ar","ca","co","ct","de","fl","ga","hi","id","il","in","ia","ks","ky","la","me","md","ma","mi","mn","ms","mo","mt","ne","nv","nh","nj","nm","ny","nc","nd","oh","ok","or","pa","ri","sc","sd","tn","tx","ut","vt","va","wa","wv","wi","wy","dc"];
var US_CITIES = ["new york","nyc","brooklyn","manhattan","queens","bronx","san francisco","sf","bay area","silicon valley","oakland","berkeley","palo alto","mountain view","sunnyvale","cupertino","menlo park","redwood city","san jose","san diego","los angeles","santa monica","irvine","seattle","bellevue","redmond","chicago","austin","dallas","houston","boston","cambridge","denver","boulder","miami","atlanta","washington","washington dc","arlington","philadelphia","phoenix","minneapolis","detroit","portland","pittsburgh","nashville","raleigh","durham","charlotte","tampa","orlando","columbus","salt lake city","sacramento","las vegas"];
var NON_US = ["dublin","ireland","london","united kingdom","england","scotland","wales","singapore","bengaluru","bangalore","hyderabad","mumbai","india","chennai","pune","gurgaon","gurugram","toronto","vancouver","montreal","canada","mexico city","mexico","tokyo","japan","sydney","melbourne","australia","berlin","munich","germany","paris","france","amsterdam","netherlands","europe","european union","emea","apac","hong kong","china","beijing","shanghai","seoul","korea","brazil","sao paulo","tel aviv","israel","zurich","switzerland","barcelona","madrid","spain","lisbon","portugal","warsaw","poland","stockholm","sweden","oslo","norway","copenhagen","denmark","helsinki","finland","dubai","uae","philippines","taiwan","thailand","argentina","colombia","chile","prague","vienna","brussels","belgium","milan","italy","auckland","new zealand","cape town","south africa","johannesburg"];
function locText(v){
  if(!v) return "";
  if(typeof v==="string") return v.trim();
  if(typeof v==="object"){
    if(v.name) return String(v.name).trim();
    if(v.locationName) return String(v.locationName).trim();
    var addr = v.postalAddress || v.address || {};
    if(addr && (addr.addressLocality || addr.addressRegion || addr.addressCountry)){
      return [addr.addressLocality, addr.addressRegion, addr.addressCountry].filter(Boolean).join(", ");
    }
  }
  return String(v).trim();
}
function hasUSMarker(s){
  s = String(s||"").toLowerCase();
  return /\b(usa|u\.s\.a\.?|u\.s\.|united states)\b/.test(s) || /\bus-remote\b|\bremote[^\w]{0,5}us\b|\bus[^\w]{0,5}remote\b/.test(s) || /(^|[,/|(]|\s)us($|[,/|)]|\s)/.test(s);
}
function hasUSPlace(s){
  s = String(s||"").toLowerCase();
  var i;
  for(i=0;i<US_STATES.length;i++){ if(s.indexOf(US_STATES[i])>-1) return true; }
  for(i=0;i<US_CITIES.length;i++){ if(s.indexOf(US_CITIES[i])>-1) return true; }
  for(i=0;i<US_ABBR.length;i++){
    var re = new RegExp("[,(/|\\s]" + US_ABBR[i] + "(\\.|,|\\)|/|\\s|$)");
    if(re.test(s)) return true;
  }
  return false;
}
function hasNonUS(s){
  s = String(s||"").toLowerCase();
  for(var i=0;i<NON_US.length;i++){
    var name = NON_US[i];
    if(s.indexOf(name)>-1) return true;
  }
  if(/(^|[^a-z])uk([^a-z]|$)/.test(s)) return true;
  return false;
}
function isUsJob(location, country, isRemote){
  var c = String(country||"").trim().toLowerCase();
  var s = String(location||"").trim();
  if(c && (c==="us"||c==="usa"||c==="u.s."||c==="u.s.a."||c==="united states"||c==="united states of america"||c.indexOf("united states")===0)) return true;
  if(c && c!=="remote" && c!=="worldwide" && c!=="global" && c!=="anywhere"){
    if(hasUSMarker(s) || hasUSPlace(s)) return true;
    return false;
  }
  if(hasUSMarker(s) || hasUSPlace(s)) return true;
  if(hasNonUS(s)) return false;
  if(isRemote || /\b(remote|anywhere|distributed|work from home)\b/i.test(s)) return true;
  return false;
}
function feedUrl(f){
  return f.type==="greenhouse"
    ? "https://boards-api.greenhouse.io/v1/boards/"+f.token+"/jobs"
    : "https://api.ashbyhq.com/posting-api/job-board/"+f.token;
}
function normDept(s){
  s = String(s||"").toLowerCase();
  if(s.indexOf("engineer")>-1||s.indexOf("technical")>-1||s.indexOf("research")>-1||s.indexOf("developer")>-1||s.indexOf("scientist")>-1) return "Engineering";
  if(s.indexOf("design")>-1) return "Design";
  if(s.indexOf("product")>-1) return "Product";
  if(s.indexOf("sales")>-1||s.indexOf("account")>-1||s.indexOf("business development")>-1) return "Sales";
  if(s.indexOf("market")>-1||s.indexOf("content")>-1||s.indexOf("brand")>-1||s.indexOf("growth")>-1) return "Marketing";
  if(s.indexOf("data")>-1) return "Data";
  return "Operations";
}
function daysFrom(iso){
  if(!iso) return 0;
  var t = Date.parse(iso);
  if(!t) return 0;
  var n = Math.floor((Date.now()-t)/86400000);
  return n<0 ? 0 : n;
}
function parseFeed(f, data){
  var out = [];
  var raw = (data && data.jobs) || [];
  raw.forEach(function(r){
    if(!r || !r.title) return;
    if(f.type==="ashby" && r.isListed===false) return;
    var loc, country="", apply="", deptRaw="", published="", isRemote=false;
    if(f.type==="greenhouse"){
      loc = locText(r.location);
      apply = r.absolute_url || "";
      deptRaw = (r.departments && r.departments[0] && r.departments[0].name) || "";
      published = r.first_published || r.updated_at || "";
      isRemote = /remote/i.test(loc);
    } else {
      loc = locText(r.locationName || r.location);
      var addr = r.address && r.address.postalAddress;
      country = (addr && addr.addressCountry) || "";
      apply = r.jobUrl || r.applyUrl || "";
      deptRaw = r.department || r.departmentName || r.team || "";
      published = r.publishedAt || "";
      isRemote = r.isRemote===true || String(r.workplaceType||"").toLowerCase()==="remote";
    }
    if(!isUsJob(loc, country, isRemote)) return;
    var label = loc || (isRemote ? "Remote — U.S." : "United States");
    var days = daysFrom(published);
    var workplace = "On-site";
    if(f.type==="ashby"){
      var wt = String(r.workplaceType||"").toLowerCase();
      if(wt==="remote" || r.isRemote===true) workplace="Remote";
      else if(wt==="hybrid") workplace="Hybrid";
      else if(wt==="onsite"||wt==="on-site"||wt==="office") workplace="On-site";
      else if(/remote/i.test(label)) workplace="Remote";
      else if(/hybrid/i.test(label)) workplace="Hybrid";
    } else {
      if(/remote/i.test(label)) workplace="Remote";
      else if(/hybrid/i.test(label)) workplace="Hybrid";
    }
    var plain = String(r.descriptionPlain||"").replace(/\s+/g," ").trim();
    var desc = plain ? plain.slice(0,280)+(plain.length>280?"…":"") : ("Live from "+f.company+"'s official hiring feed. Open the role to read the full description and apply on the company's own careers site.");
    out.push({title:r.title, company:f.company, location:label, workplace:workplace, dept:normDept(deptRaw+" "+r.title), days:days, applyUrl:apply, desc:desc});
  });
  out.sort(function(a,b){ return a.days-b.days; });
  return out.slice(0,60);
}
function tryLiveSync(){
  var label = nowEtLabel();
  document.getElementById("syncText").textContent = "Checking live feeds…";
  var liveJobs = [];
  var feedsOk = 0, settled = 0, failed = 0;
  function finish(){
    if(feedsOk>0 && liveJobs.length){
      var maxId = 0;
      // Replace the baked-in snapshot with live official listings so invented fallback roles are not mixed in.
      JOBS = liveJobs.map(function(lj, i){
        return {id:i+1, title:lj.title, company:lj.company, location:lj.location, workplace:lj.workplace, type:"Full-time", dept:lj.dept, level:"Mid", salMin:null, salMax:null, days:lj.days, isNew:lj.days<=7, featured:false, skills:[], desc:lj.desc, applyUrl:lj.applyUrl||""};
      });
      document.getElementById("syncText").textContent = "Live · "+JOBS.length+" USA roles from official feeds";
      document.getElementById("statUpdated").textContent = "Live sync "+label+" · "+JOBS.length+" roles";
      document.getElementById("footUpdated").textContent = "Live sync: " + label;
      renderSpotlight(); renderDirectory(); renderJobs(); renderRoles();
    } else {
      document.getElementById("syncText").textContent = "Snapshot · official listings as of page publish";
      document.getElementById("statUpdated").textContent = "Snapshot · last checked "+label;
      document.getElementById("footUpdated").textContent = "Snapshot fallback · last checked " + label;
    }
  }
  if(!window.fetch){ finish(); return; }
  FEEDS.forEach(function(f){
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var to = setTimeout(function(){ if(ctrl) ctrl.abort(); }, 20000);
    fetch(feedUrl(f), ctrl ? {signal: ctrl.signal} : {})
      .then(function(r){ if(!r.ok) throw new Error("bad"); return r.json(); })
      .then(function(data){
        feedsOk++;
        parseFeed(f, data).forEach(function(lj){ liveJobs.push(lj); });
      })
      .catch(function(){ failed++; })
      .then(function(){ clearTimeout(to); settled++; if(settled===FEEDS.length) finish(); });
  });
}
'''


def replace_once(text: str, old: str, new: str, label: str) -> str:
    if old not in text:
        raise SystemExit(f"pattern not found: {label}")
    return text.replace(old, new, 1)


def patch_html(text: str, jobs_js: str, snapshot_count: int, snapshot_stamp: str) -> str:
    # SEO head
    old_head = """<title>Startboard — Startup Jobs Only</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
"""
    new_head = f"""<title>Startboard — USA Startup Jobs</title>
<meta name="description" content="A free USA-focused board of live roles from official startup hiring feeds, including Stripe, OpenAI, Anthropic, Notion, Ramp, and more. Apply on the company's own posting." />
<link rel="canonical" href="{LIVE_URL}/" />
<meta name="robots" content="index,follow" />
<meta property="og:title" content="Startboard — USA Startup Jobs" />
<meta property="og:description" content="Live USA roles from official startup hiring feeds. No staffing-agency spam. Apply on the company's own posting." />
<meta property="og:url" content="{LIVE_URL}/" />
<meta property="og:type" content="website" />
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%231d4ed8'/%3E%3Cpath d='M16 6 7 11v10l9 5 9-5V11l-9-5Z' fill='none' stroke='white' stroke-width='2'/%3E%3C/svg%3E" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
"""
    text = replace_once(text, old_head, new_head, "head/title")
    # also remove the empty data favicon if still present before title was the only icon
    text = text.replace('<link rel="icon" href="data:," />\n', "")

    # Hero copy: USA focus, no invented salary promise
    text = replace_once(
        text,
        "<h1><span>Startup Jobs</span> — build the future, without the noise.</h1>\n      <p class=\"lede\">Only venture-backed startups. No big-tech reposts, no staffing-agency spam. Every listing shows salary when the company publishes it, plus stage, location, and how fresh it is.</p>",
        "<h1><span>USA Startup Jobs</span> — build the future, without the noise.</h1>\n      <p class=\"lede\">A USA-focused board of official roles from venture-backed startups. No big-tech reposts, no staffing-agency spam. Every Apply link goes to the company's own posting.</p>",
        "hero",
    )

    text = text.replace("Updated Dec 1, 2026", f"Snapshot {snapshot_stamp}")

    # Post form honesty
    text = replace_once(
        text,
        "<h2 id=\"postTitle\">Post a startup job — free</h2><p style=\"margin:6px 0 0;color:var(--muted);font-size:14px\">Publishes instantly on this board. Download the standalone file afterwards to keep it in your hosted copy.</p>",
        "<h2 id=\"postTitle\">Post a USA startup job — free</h2><p style=\"margin:6px 0 0;color:var(--muted);font-size:14px\">This preview stays in your browser session only. It is not saved for other visitors. Download the standalone file afterwards if you want it in a hosted copy of the board.</p>",
        "post title",
    )
    text = text.replace(
        '<span style="font-size:12.5px;color:var(--muted)">Free during launch · No account needed</span>',
        '<span style="font-size:12.5px;color:var(--muted)">Free · session only · USA roles</span>',
    )

    # Employer card mention of $299 competitor — keep as comparison is not monetization of this site,
    # but avoid sounding like a paid launch. Leave as-is (informational).

    # Replace JOBS array
    m = re.search(r"var JOBS = \[", text)
    if not m:
        raise SystemExit("JOBS array not found")
    start = m.start()
    # find matching ]; at JS top level after start
    i = m.end() - 1
    depth = 0
    end = None
    while i < len(text):
        ch = text[i]
        if ch == "[":
            depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0:
                # include following semicolon if present
                end = i + 1
                if end < len(text) and text[end] == ";":
                    end += 1
                break
        i += 1
    if end is None:
        raise SystemExit("could not find end of JOBS array")
    text = text[:start] + jobs_js + text[end:]

    # Insert applyLink helper after co() function
    needle = "function co(name){ for(var i=0;i<COMPANIES.length;i++) if(COMPANIES[i].name===name) return COMPANIES[i]; return COMPANIES[0]; }"
    if needle not in text:
        raise SystemExit("co() not found")
    text = text.replace(needle, needle + NEW_JS_HELPERS, 1)

    # Replace FEEDS through tryLiveSync
    m = re.search(r"var FEEDS = \[", text)
    if not m:
        raise SystemExit("FEEDS not found")
    m2 = re.search(r"function tryLiveSync\(\)\{", text)
    if not m2:
        raise SystemExit("tryLiveSync not found")
    # find end of tryLiveSync
    i = m2.end() - 1
    depth = 0
    end = None
    while i < len(text):
        ch = text[i]
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                end = i + 1
                break
        i += 1
    if end is None:
        raise SystemExit("could not find end of tryLiveSync")
    text = text[: m.start()] + NEW_SYNC + text[end:]

    # Apply URL wiring
    text = replace_once(
        text,
        'if(j) window.open(co(j.company).careers, "_blank", "noopener");',
        'if(j) window.open(applyLink(j), "_blank", "noopener");',
        "list apply",
    )
    text = replace_once(
        text,
        "document.getElementById(\"detailApply\").href = c.careers;",
        "document.getElementById(\"detailApply\").href = applyLink(currentJob);",
        "detail apply",
    )
    text = replace_once(
        text,
        'var text = currentJob.title + " at " + currentJob.company + " — " + currentJob.location + " (" + currentJob.workplace + ")" + (salaryText(currentJob) ? " · " + salaryText(currentJob) : "") + " · Apply: " + co(currentJob.company).careers;',
        'var text = currentJob.title + " at " + currentJob.company + " — " + currentJob.location + " (" + currentJob.workplace + ")" + (salaryText(currentJob) ? " · " + salaryText(currentJob) : "") + " · Apply: " + applyLink(currentJob);',
        "share apply",
    )

    # Honest post toast
    text = replace_once(
        text,
        'toast("Published — your job is now at the top of the board");',
        'toast("Added in this browser session only — other visitors will not see it unless you download and host the file");',
        "post toast",
    )

    # Snapshot footer default text
    text = text.replace(
        'id="footUpdated">Snapshot: Dec 1, 2026 · 8:47 AM ET</p>',
        f'id="footUpdated">Official snapshot: {snapshot_stamp}</p>',
    )

    # sync text in page if hardcoded
    text = text.replace("Snapshot · Dec 1, 2026", f"Snapshot · {snapshot_stamp}")

    return text


def main():
    PUBLIC.mkdir(parents=True, exist_ok=True)
    print("Fetching official feeds…")
    jobs, report = fetch_all(per_company=40)
    # stable-ish order: newest first, then company
    jobs.sort(key=lambda j: (j["days"], j["company"], j["title"]))
    # cap snapshot size
    if len(jobs) > 360:
        jobs = jobs[:360]
    for i, j in enumerate(jobs, start=1):
        j["id"] = i

    et = timezone(timedelta(hours=-5))
    stamp = datetime.now(et).strftime("%b %-d, %Y · %-I:%M %p ET")
    (ROOT / "feed-report.json").write_text(json.dumps({"stamp": stamp, "count": len(jobs), "feeds": report}, indent=2) + "\n")
    (PUBLIC / "jobs.json").write_text(json.dumps({"updated": stamp, "count": len(jobs), "jobs": jobs}, ensure_ascii=False) + "\n")

    html = ORIGINAL.read_text(encoding="utf-8")
    html = patch_html(html, jobs_to_js(jobs), len(jobs), stamp)
    (PUBLIC / "index.html").write_text(html, encoding="utf-8")

    (PUBLIC / "robots.txt").write_text(
        f"User-agent: *\nAllow: /\nSitemap: {LIVE_URL}/sitemap.xml\n"
    )
    (PUBLIC / "sitemap.xml").write_text(
        f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>{LIVE_URL}/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
"""
    )
    print(f"Wrote {len(jobs)} snapshot jobs, index { (PUBLIC/'index.html').stat().st_size } bytes")


if __name__ == "__main__":
    main()
