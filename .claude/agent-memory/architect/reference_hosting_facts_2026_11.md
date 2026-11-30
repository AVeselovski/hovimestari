---
name: Fly, Vercel and Resend hosting facts (verified 2026-11-30)
description: Fly Managed Postgres regions/plans/limits, unmanaged PG gone from docs, Vercel function region and Turborepo build, Resend test sender, docs-as-markdown trick
type: reference
---

Verified 2026-11-30 for docs/design/go-live.md. Re-check before a runbook depends on it.

- Fly docs serve markdown: `curl -sL https://docs.fly.io/<path>.md`; index at docs.fly.io/llms.txt and /_llms/fly-docs/fly-docs.txt. WebFetch on fly.io/docs hits 301s to docs.fly.io. Vercel docs also answer `.md` (vercel.com/docs/<path>.md).
- Fly docs now cover only Managed Postgres (MPG); unmanaged `fly postgres create` is not documented, and finanssi's TODO calls it archived. MPG regions (docs.fly.io/reference/regions.md): ams, fra, lhr, iad, ... **not arn, not cdg**.
- MPG Developer plan (`fly mpg create --plan dev-256`, flyctl >= 0.5.15): $4/30 days, 2 nodes 256MB HA, 1–5GB, **no PgBouncer (direct URL)**, 20 connections, daily backup kept 1 day, maintenance any time, auto-pause after 15 min with no connection (wake 15–25 s). Basic: $38 + $0.28/GB, PgBouncer, 10-day backups, PITR. `fly mpg create` defaults to PG 17; `--pg-major-version 16` exists. `fly mpg connect <id> -c '...'` (repeatable). `fly mpg attach` prints the URL with password. pg_trgm and unaccent listed; ICU collations never mentioned.
- Fly asks node-postgres users for `maxLifetimeSeconds: 600` (proxy drains 10 min on restarts).
- Fly prices (iad): shared-cpu-1x 512MB $3.69/mo; fra about 15 % more. Free plan: $5 usage/month once a card is added. Static egress IP ~$3.60/mo. Builders free.
- Vercel: functions default to iad1 for every new project; Hobby has a single region; set `regions` in vercel.json. Turborepo build command `turbo run build`, scoped by root directory. Vercel has fra1 and arn1, no Amsterdam.
- Resend `onboarding@resend.dev` sends only to the account's own address (403 otherwise).
- Claude help (support.claude.com custom connectors, 2026-11-30): Pro/Max custom connector has "Request headers" for a fixed credential, no longer called beta. Calls come from Anthropic's cloud for every client incl. mobile. Whether it sends `Origin` is unknown.
- The agents' container reaches *.fly.dev (finanssiappis-backend.fly.dev/livez answered 200).
