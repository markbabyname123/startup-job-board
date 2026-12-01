# Startboard (USA startup job board)

Live URL: https://startupjobsusa.com/

A USA-only board of official startup job postings, including many early-stage companies discovered from Hacker News “Who is hiring” threads and verified on their own ATS boards. The hosted site refreshes itself on a free Cloudflare Worker cron (every 5 minutes, one work unit per run, a full cycle about every 6 hours). It does not depend on Grok Bot or any laptop after deploy.

## How refresh works

1. A Cron Trigger (`*/5 * * * *`) runs `scheduled()` in `src/index.js`.
2. Each tick does one unit of work (one employer board, one aggregator feed, one HN comment page, or one chunk of a large payload such as OpenAI’s Ashby feed). Large JSON/RSS bodies are stored in KV and scanned in slices so a single run stays within the Workers Free 10 ms CPU limit.
3. Official USA jobs are written to Workers KV (`live:*` and `archive:*`). If a feed fails, the last good data for that company is kept. The combined open-job snapshot is never replaced with an empty list.
4. `/snapshot.json` (and `/jobs.json`) serve that snapshot, including a `generatedAt` / `generatedAtEt` timestamp. The homepage loads it first, then live-syncs core employer feeds in the browser and merges those updates without dropping small-startup listings from the snapshot.
5. `/sitemap.xml` is rebuilt from the catalog after successful refresh steps, including company, role, and job archive URLs and `lastmod`.

Data lives in the `BOARD` KV namespace on the same Cloudflare account (free tier).

## Closed-job archive (SEO)

Every job ever seen is stored with `firstSeen` and `lastSeen` from official data only. When a successful fetch no longer includes a job, it is marked `closed` (not on a failed fetch). Closed job pages say the role is closed, never show Apply, and link to the company’s careers or the official source. Open employer-ATS jobs may include JobPosting structured data; aggregator-sourced jobs do not (several feeds forbid Google Jobs syndication). Thin pages use `noindex`. Archives prune closed roles after 12 months, with caps of 1,000 jobs per company and 8,000 overall.

Crawlable routes: `/companies`, `/companies/{slug}`, `/roles`, `/roles/{slug}`, `/jobs/{company}/{slug}`, `/sources`, `/guides` and guide articles, `/industries` and industry collections, `/funding` and funding profiles, `/blog` and blog articles, `/locations` and city/remote landings.

## Sources

Used (official public APIs or RSS, with required attribution and a link to the original posting):

- Employer boards: Greenhouse, Ashby, Lever, Workable, SmartRecruiters, Recruitee, BambooHR, Teamtailor, Breezy, Pinpoint, Rippling, and Gem. A company registry (`data/registry.json`) is built from official HN “Who is hiring” threads (Algolia) and each board token is verified against the official ATS API before jobs are stored. The daily cron walks the registry in small batches and stores many companies per KV key so the free plan stays within 1,000 KV writes/day.
- Hacker News (official Algolia API)
- Remotive (public API; name Remotive and link to the Remotive URL; at most a couple of requests a day)
- Remote OK (public API; followed link to the Remote OK URL; no Remote OK logo)
- We Work Remotely (official public RSS)
- Himalayas (official public RSS of the latest 100 jobs; not the full API dump)
- Jobicy (public API; “Jobs powered by Jobicy”; Jobicy URLs preserved)

Not used: Arbeitnow (terms appear to restrict public display; Germany-focused); LinkedIn, Wellfound, Indeed, Glassdoor, and Crunchbase (no licensed public aggregation; scraping forbidden); api.ycombinator.com (robots.txt Disallow: /); yc-oss dump (no published license); Product Hunt (API key required). SEC Form D filings are public, but company names are not auto-matched to EDGAR (too many false positives, and it would not fit the free request budget), so funding amounts and raise dates are shown only when a source already in our data states them.

## Deploy ($0)

From a directory that already has a writable `node_modules` (for example `/workspace/civic-sites/petitions`):

    export HOME=/home/box XDG_CONFIG_HOME=/home/box/.config XDG_CACHE_HOME=/tmp/cache
    wrangler deploy --config /workspace/startup-job-board/wrangler.toml

Custom domain: https://startupjobsusa.com/ (Cloudflare Registrar, attached to this Worker). www.startupjobsusa.com and the workers.dev URL 301 to the apex. The workers.dev hostname remains enabled so cron and deploys still work.

## Local files

- `original/startboard-index.html` — complete original Muse file
- `public/` — static homepage, robots.txt
- `src/` — Worker, refresh, archive pages
- `scripts/build_site.py` — optional local snapshot rebuild (does not replace the cron)

## Pay, stage, and job descriptions

Salary ranges appear only when an official source states an annual USD figure. Job pages include a sanitized official description when the employer API provides one. JobPosting JSON-LD is used only for open employer-ATS roles that have a real full description and a posted date; closed roles never get that markup.
