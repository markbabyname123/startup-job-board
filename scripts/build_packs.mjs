/**
 * Build KV pack files + snapshot/catalog/sitemap from:
 *  - existing core/aggregator archives in /tmp/kv-rebuild (if present)
 *  - data/jobs-seed.json and data/registry.json from discovery
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  capNewest, sortNewest, dedupeJobs, formatEt, isoDate, companySlug, daysFrom,
  MAX_SNAPSHOT, SNAPSHOT_CAP_CORE, SNAPSHOT_CAP_SMALL, SNAPSHOT_CAP_AGG, CORE_NAMES, KV_BATCH_SIZE,
} from "../src/board.js";
import { buildSitemap } from "../src/pages.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = "/tmp/sjb-packs";
const OLD = "/tmp/kv-rebuild";

function capFor(name, typ) {
  if (CORE_NAMES.has(name)) return SNAPSHOT_CAP_CORE;
  if (["api","rss"].includes(typ) || ["Hacker News","Remotive","Remote OK","We Work Remotely","Himalayas","Jobicy"].includes(name)) return SNAPSHOT_CAP_AGG;
  return SNAPSHOT_CAP_SMALL;
}

function loadOldArchives() {
  const map = { Airtable:"archive-Airtable.json", Anthropic:"archive-Anthropic.json", Discord:"archive-Discord.json",
    Gusto:"archive-Gusto.json", "Hacker News":"archive-Hacker_News.json", Harvey:"archive-Harvey.json",
    Himalayas:"archive-Himalayas.json", Jobicy:"archive-Jobicy.json", Linear:"archive-Linear.json",
    Mercury:"archive-Mercury.json", Notion:"archive-Notion.json", OpenAI:"archive-OpenAI.json",
    Perplexity:"archive-Perplexity.json", Ramp:"archive-Ramp.json", "Remote OK":"archive-Remote_OK.json",
    Remotive:"archive-Remotive.json", Stripe:"archive-Stripe.json", "We Work Remotely":"archive-We_Work_Remotely.json" };
  const out = {};
  if (!fs.existsSync(OLD)) return out;
  for (const [name, file] of Object.entries(map)) {
    const p = path.join(OLD, file);
    if (!fs.existsSync(p)) continue;
    try { out[name] = JSON.parse(fs.readFileSync(p, "utf8")); } catch { /* skip */ }
  }
  return out;
}

function emptyPack() { return { companies: {}, updatedAt: isoDate() }; }

const now = isoDate();
const old = loadOldArchives();
const registry = JSON.parse(fs.readFileSync(path.join(ROOT, "data/registry.json"), "utf8"));
const seed = JSON.parse(fs.readFileSync(path.join(ROOT, "data/jobs-seed.json"), "utf8"));

const packs = { "jobs:core": emptyPack(), "jobs:agg": emptyPack() };
const AGG = new Set(["Hacker News","Remotive","Remote OK","We Work Remotely","Himalayas","Jobicy"]);

for (const [name, jobs] of Object.entries(old)) {
  const slug = companySlug(name);
  const rec = { name, jobs, info: { ok: true, migrated: true }, updatedAt: now };
  if (AGG.has(name)) packs["jobs:agg"].companies[slug] = rec;
  else packs["jobs:core"].companies[slug] = rec;
}

for (const [slug, rec] of Object.entries(seed)) {
  const c = (registry.companies || []).find((x) => x.slug === slug);
  const batchId = c && Number.isInteger(c.batchId) ? c.batchId : 0;
  const key = "jobs:b" + batchId;
  if (!packs[key]) packs[key] = emptyPack();
  // If this slug already lives in core (same company), skip seed to avoid dupes
  if (packs["jobs:core"].companies[slug]) continue;
  packs[key].companies[slug] = { name: rec.name, jobs: rec.jobs || [], info: rec.info || {}, updatedAt: now, stage: c && c.stage || null };
}

const status = {};
let open = [];
const companies = {};
const allForSitemap = [];
for (const [key, pack] of Object.entries(packs)) {
  pack.updatedAt = now;
  for (const [slug, rec] of Object.entries(pack.companies)) {
    const typ = (rec.info && rec.info.type) || (AGG.has(rec.name) ? "api" : "ats");
    const liveOpen = (rec.jobs || []).filter((j) => j.status === "open");
    open = open.concat(capNewest(liveOpen, capFor(rec.name, typ)));
    status[rec.name] = { ok: true, updatedAt: rec.updatedAt || now, live: liveOpen.length, archive: (rec.jobs||[]).length, raw: (rec.info && rec.info.raw) || liveOpen.length, type: typ, pack: key };
    for (const j of rec.jobs || []) {
      const js = j.companySlug || companySlug(j.company || rec.name);
      const row = companies[js] || { company: j.company || rec.name, slug: js, bucket: rec.name, pack: key, open: 0, closed: 0, lastmod: "", stage: rec.stage || j.stage || null };
      if (j.status === "open") row.open++; else row.closed++;
      if (j.lastSeen && j.lastSeen > row.lastmod) row.lastmod = j.lastSeen;
      companies[js] = row;
      allForSitemap.push({
        companySlug: js, slug: j.slug, lastSeen: j.lastSeen, status: j.status,
        company: j.company || rec.name, dept: j.dept, title: j.title,
        location: j.location || "", source: j.source || "", workplace: j.workplace || "",
        pack: key, bucket: rec.name,
      });
    }
  }
}

open = dedupeJobs(sortNewest(open));
if (open.length > MAX_SNAPSHOT) open = open.slice(0, MAX_SNAPSHOT);
for (const j of open) { j.days = daysFrom(j.publishedAt || j.lastSeen); j.isNew = j.days <= 7; }
const snap = {
  generatedAt: now,
  generatedAtEt: formatEt(),
  count: open.length,
  jobs: open,
  feeds: status,
  note: { cycleComplete: true, discovery: true },
};
const companyList = Object.values(companies).sort((a, b) => a.company.localeCompare(b.company));
const catalog = { generatedAt: snap.generatedAt, generatedAtEt: snap.generatedAtEt, companies: companyList, jobs: allForSitemap };
const sm = buildSitemap(snap.generatedAt.slice(0, 10), companyList, allForSitemap);

fs.mkdirSync(OUT, { recursive: true });
for (const [key, pack] of Object.entries(packs)) {
  const fn = key.replace(":", "_") + ".json";
  fs.writeFileSync(path.join(OUT, fn), JSON.stringify(pack));
}
fs.writeFileSync(path.join(OUT, "snapshot.json"), JSON.stringify(snap));
fs.writeFileSync(path.join(OUT, "catalog.json"), JSON.stringify(catalog));
fs.writeFileSync(path.join(OUT, "sitemap.xml"), sm);
fs.writeFileSync(path.join(OUT, "status.json"), JSON.stringify(status));
fs.writeFileSync(path.join(OUT, "registry.json"), JSON.stringify(registry));
const bySrc = {};
for (const j of open) bySrc[j.source || "?"] = (bySrc[j.source || "?"] || 0) + 1;
console.log(JSON.stringify({
  packs: Object.keys(packs),
  companies: companyList.length,
  open: snap.count,
  sitemap: allForSitemap.length,
  generatedAtEt: snap.generatedAtEt,
  sources: bySrc,
}, null, 2));
