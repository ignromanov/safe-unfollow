---
layout: default
title: "Privacy Policy — Your Data Never Leaves Your Device"
description: 'Where to read the SafeUnfollow privacy policy, and the short version — your Instagram export is processed in your browser and never uploaded.'
permalink: /privacy/
last_updated: 2026-12-15
---

# Privacy Policy

**The full, current policy lives at [safeunfollow.app/privacy](https://safeunfollow.app/privacy).**
That page is the only one we maintain, and it is the one to read before deciding whether to
trust this tool. This page exists so the documentation has a Privacy entry; it deliberately
does not restate the policy, because a second copy is a second thing to keep true.

## The short version

**Your Instagram export never leaves your browser.** The ZIP is opened, parsed and stored
locally in IndexedDB.
There is no account, no Instagram login, and no server that receives your Instagram export —
which is also why no advertiser is ever handed it to target with.

That claim is about *your Instagram data*, and only about it. The site itself does talk to a
handful of third parties, and the canonical policy names what each one receives:

| Who | What they get | Where |
|-----|---------------|-------|
| Cloudflare | standard web server logs (IP, timestamp, requested URL) for the site and for our analytics server; nightly backups of the analytics database, deleted after 30 days | every page |
| Umami | page views, product events, and your export's size: the file, the accounts in it and in each list. No usernames, never the export itself. Runs on our own server; location is stored as country only, records are kept 25 months | every page |
| OVHcloud (Canada) | the disk our analytics server runs on — the Umami database lives there | every page |
| Google Analytics 4 | page views, referral source, coarse location and `_ga` cookies (consent-gated in EEA/UK/CH; Google Signals off; cleared by "Don't Track Me"). Never receives anything from your export | every page; none with Pro |
| Google AdSense | ad requests and advertising cookies, subject to your consent choice | the units we place are on `/`, `/upload` and `/results`; Google's own automatic placements can appear on any screen once its script has started; none with Pro |
| Google (Funding Choices) | your consent choice; on desktop, whether an ad blocker is stopping the ads | every page but `/sample`, not with Pro; the check needs consent in the EEA, UK and Switzerland |
| Dodo Payments | your email if you buy Pro; your licence key and activation id on activation and checks; on the checkout link, your device class, language and country. Its reply names the buyer; we keep none | Pro only |
| Tally | the feedback or survey answers you type, plus your language, the page you sent it from and the site version — and only if you open the form | `/results`, on click |

Ads run on this site (none with Pro), including `/upload`, where your export is read. Ads and
Pro pay for the free analysis. None of them receives the export itself — it is never uploaded anywhere. Our own analytics do record measurements of it, and the canonical policy names them.

## Verify rather than believe

- **Source code**: [github.com/ignromanov/safe-unfollow](https://github.com/ignromanov/safe-unfollow) — AGPL-3.0, auditable
- **Network tab**: upload a file with DevTools open; no request carries its contents
- **Offline**: run an analysis, then cut the network — everything you have already opened keeps working; a first visit still needs a connection

## Related

- **[Full Privacy Policy](https://safeunfollow.app/privacy)** — the canonical document
- **[Terms of Service](https://safeunfollow.app/terms)**
- **[Security policy](https://github.com/ignromanov/safe-unfollow/blob/main/SECURITY.md)** — for reporting vulnerabilities