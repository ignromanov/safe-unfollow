---
title: "SafeUnfollow Roadmap: Planned Features"
description: 'What SafeUnfollow does today and what is planned next: comparing two exports over time, more parsed lists, and export options.'
last_updated: 2026-12-22
---

# Roadmap

## What ships today {: #what-ships-today-}

Release notes for each version are in the [CHANGELOG](https://github.com/ignromanov/safe-unfollow/blob/main/CHANGELOG.md).

### Core functionality
- **Unfollow tracking** — Find who unfollowed you and who you don't follow back
- **Follow dates** — When you followed each account and when each follower followed you, on every row and in the export
- **HTML and JSON exports** — Reads either format Instagram offers in its download dialog
- **Smart badges** — Following, Followers, Mutuals, Not following back, Not followed back, Pending, Restricted, Close friends, Unfollowed, Dismissed
- **Lightning search** — Trigram/prefix indexes, designed for sub-2ms search even at 1M+ accounts
- **Advanced filtering** — BitSet-based filtering designed to stay interactive for any badge combination
- **Cleanup queue** — Go through "Not following back" one account at a time, with 10 free actions a day, marks saved in your browser and a question when you return from a profile; you unfollow in Instagram yourself
- **Direct profile links** — Click to open Instagram profiles in new tabs

### User experience
- **Modern UI** — shadcn/ui components with Tailwind CSS and OKLCH colors
- **Drag & drop upload** — Easy ZIP file upload with visual feedback
- **Responsive design** — Works on desktop, tablet, and mobile (85% of visits are mobile)
- **3-way theme toggle** — Light / Dark / System with OS preference detection
- **Accessibility** — ARIA labels, keyboard navigation, screen reader support, skip links
- **Error recovery** — ErrorBoundary with graceful error handling and recovery UI

### Internationalization (i18n)
- **10 languages** — English, Spanish, Russian, German, Portuguese, Turkish, Indonesian, Japanese, Arabic, French
- **Arabic RTL support** — Full right-to-left layout for Arabic
- **Pre-rendered pages** — every route, in every language, built ahead of time with vite-react-ssg
- **Localized meta tags** — Dynamic title/description per language for SEO
- **Browser language detection** — Auto-redirects to preferred language

### Progressive web app (PWA)
- **Installable** — Add to home screen on iOS/Android/Desktop
- **Service worker** — Workbox runtime caching; pages you have already opened keep working with the network off, a first visit does not

### Performance & quality
- **IndexedDB v2** — Columnar storage, designed for ~40x space reduction (~5 MB at 1M accounts)
- **FastBitSet.js** — Bitwise filtering, 1 bit per account per badge
- **Web Workers** — Filter operations off the main thread via Comlink
- **TanStack Virtual** — Lazy loading, designed for 60 FPS scrolling at 1M+ items
- **Search indexes** — Trigram/prefix for O(1) lookups
- **Coverage gates** — 85% statements and lines, 80% branches and functions, enforced on every run (`vitest.config.ts`)
- **TypeScript strict mode** — Full type safety with zero `any` types

### Privacy & security
- **Local processing** — SafeUnfollow reads your Instagram export in your browser and never sends the file to a server
- **No Instagram login** — Uses official Instagram data export only
- **Open source** — AGPL-3.0 license, full transparency

### Analytics (privacy-respecting)
- **Umami Analytics** — Self-hosted usage statistics that never receive usernames or your export file

### Data export
- **CSV, JSON and HTML report export** — a free sample of the first 10 accounts in any format, then Pro for the full list (a one-time payment for 30 days or a year)

---

## Next {: #next-}

### Data export
- **Export customization** — Choose which columns to include

### Upload UX improvements
- **Mobile file picker hints** — iOS/Android-specific file location guidance
- **Better error diagnostics** — More specific error messages for common mistakes

### Enhanced data parsing
- **Blocked users support** — Parse and display blocked accounts
- **Favorites support** — Parse and display favorited accounts

---

## Later {: #later-}

### Historical tracking
- **Multiple data imports** — Compare data from different time periods
- **Change detection** — See who unfollowed since last upload
- **Timeline view** — Visualize follower changes over time

### Advanced UI features
- **Grouping and sorting** — Group accounts by various criteria
- **Custom filters** — User-defined filter combinations
- **Saved views** — Save and restore filter combinations
- **Keyboard shortcuts** — Quick actions for power users

---

## Long-term {: #long-term-}

### Advanced analytics
- **Connection patterns** — Analyze follow/unfollow patterns
- **Growth tracking** — Track follower growth over time
- **Engagement insights** — Correlate with post engagement data

### Integration features
- **Calendar integration** — Schedule regular analysis sessions

---

## Never (privacy principles) {: #never-privacy-principles-}

### Authentication & live data
- **Instagram login/authentication** — No direct Instagram API access
- **Live data fetching** — No real-time Instagram data requests
- **Active follow/unfollow actions** — No automated account actions

### Data collection
- **Server-side processing** — All processing remains client-side
- **Profiling you from your export** — it never reaches us, so nothing can be built from it
- **Handing your export to anyone** — it never leaves your browser. What the site's own
  third parties do receive is spelled out below and in the Privacy Policy

### Commercial features
- **Subscriptions** — Finding your unfollowers is free in full, forever. The only paid item is Pro, a one-time payment for 30 days or a year that never renews, for downloading the list as a file and opening the ready-made lists in full, and the download gives you a free sample first
- **Paywalling the analysis** — Every badge, filter and account stays free however large your export is. The ready-made lists that Pro opens are shortcuts into those free lists
- **Data monetization** — No selling or monetizing user data, and no advertiser ever receives it

The site does carry advertising, which is how the free analysis is paid for. Ads are served
by Google AdSense and cannot target your Instagram data, because that data never leaves your
browser. See the [Privacy Policy](https://safeunfollow.app/privacy) for what
each third party does and does not receive.

---

## Release history

Every version since v1.6.0 is also archived on Zenodo, under the concept DOI
[10.5281/zenodo.22663615](https://doi.org/10.5281/zenodo.22663615).

### v1.9.3 (December 22, 2026)
- **Both Pro passes in view** — The Pro screen shows the 30-day and 1-year passes side by side above the pay button, with the 30-day pass selected first

### v1.9.2 (December 21, 2026)
- **One-screen export guide** — Four steps on one screen, the same on the landing page and on the upload page, which now shows a single upload panel without a flash of the old one
- **Back with your file** — If you said you requested your export, the upload page remembers it in your browser for 4 days and shows a "your file is ready" panel when you return
- **Privacy** — Text from your archive no longer goes into error events or GitHub issue drafts, and the Privacy Policy names every list the browser reads

### v1.9.1 (December 17, 2026)
- **Run your own copy** — The open-source build now works with no keys: on localhost every feature is open, and at any other address it keeps the free limits and links to safeunfollow.app
- **Privacy Policy** — Says that we record roughly how long the Pro screen stays open and which pass is selected when you close it

### v1.9.0 (December 15, 2026)
- **Cleanup queue** — Work through "Not following back" one account at a time, oldest follow first; your marks stay in your browser, you unfollow in Instagram yourself, and 10 actions a day are free
- **Filter hints** — Every filter says in plain words who is in it, and you can hide the hints
- **Export size up front** — The format dialog shows how much of the list the free sample covers before you download
- **More accurate counts** — "Not following back" now includes accounts that accepted your follow request

### v1.8.1 (December 2, 2026)
- **Export guide** — If you already have `followers_1.html` or `followers_1.json`, the guide starts with what to do with it
- **Easier to read and tap** — Higher-contrast text, larger touch targets on phones, and right-to-left fixes in Arabic
- **Language fix** — Privacy, Terms and the English-only guides open for readers who chose another language

### v1.8.0 (December 1, 2026)
- **Pro passes** — The one-time export is replaced by Pro, paid once for 30 days or a year and never renewed. It unlocks the complete export file, and while it is active, ad scripts and Google Analytics don't load in that browser, in the app or in the docs. The analysis stays free in full
- **Choose a format first** — Every Download asks for CSV, JSON or an HTML report; the free sample is the first 10 accounts in any of them
- **Earlier buyers** — A one-time export key keeps its terms, never expires, now includes every Pro feature and works in up to 30 browsers
- **Faster first load** — Less JavaScript on the homepage, and results show a loading state instead of zeros while they are read

### v1.7.1 (November 19, 2026)
- **Licence** — SafeUnfollow is now AGPL-3.0-only; versions up to v1.7.0 remain MIT
- **Translated pages** — When your browser machine-translates the page into one of our ten languages, SafeUnfollow offers its own translation, and the upload button and usernames survive the translator
- **HTML export dates** — German, Russian, Ukrainian, Polish, Czech and Greek exports, which write the month as it reads next to a day, are now dated correctly
- **New look** — New logo, app icons and social preview image

### v1.7.0 (November 9, 2026)
- **Follow dates** — When you followed each account and when each follower followed you, on every row of the results and in the CSV and JSON export
- **HTML report** — The export is a readable HTML report; the free sample shows every count and the first 10 accounts
- **One description everywhere** — Search engines and AI assistants get the same account of SafeUnfollow on every page, including that it is not affiliated with safeunfollow.com or any browser extension named SafeUnfollow

### v1.6.0 (September 8, 2026)
- **HTML exports** — An export downloaded in HTML instead of JSON is read instead of refused
- **Citable** — The first tagged release, archived on Zenodo with a DOI

### v1.5.0 (January 14, 2026)
- **i18n Meta Tags** — Dynamic localized meta tags for all languages
- **Arabic RTL** — 11th language with full RTL support
- **System Theme** — 3-way theme toggle (light/dark/system)
- **Error Handling** — ErrorBoundary, 404 page, RouteErrorPage

### v1.4.0 (January 12, 2026)
- **Wizard Improvements** — Calendar reminder, deep links
- **Architecture Cleanup** — Removed V2 components, renamed HeaderV2

### v1.3.0 (January 11, 2026)
- **SSG Migration** — 80 pre-rendered pages with vite-react-ssg
- **Web Worker Filtering** — IndexedDBFilterEngine off main thread
- **PWA Support** — vite-plugin-pwa with 176 precached entries
- **Self-hosted Fonts** — @fontsource (LCP -400ms)
- **Dynamic OG Images** — @vercel/og for social sharing

### v1.2.0 (January 10, 2026)
- **Eight more languages** — ES, RU, DE, PT, TR, HI, ID, JA
- **FAQ Section** — Schema.org FAQPage structured data
- **HowTo Section** — Schema.org HowTo markup

### v1.1.0 (January 7, 2026)
- **Sample Data Mode** — Try without uploading personal data
- **Diagnostic Errors** — Rich error UI for upload failures
- **BuyMeACoffee Widget** — Donation support

### v1.0.0 (October 9, 2025)
- **IndexedDB v2** — Columnar storage, designed for ~40x space reduction
- **FastBitSet.js** — Bitwise filtering, 1 bit per account per badge
- **Modern UI** — shadcn/ui + Tailwind CSS migration
- **Search Indexes** — Trigram/prefix for instant search

---

## Performance targets

| Metric | v0.9 | v1.5.0 target |
|--------|------|--------|
| Accounts supported | 50k | 1M+ |
| Filter speed (1M) | 150ms | ~5ms |
| Search speed | 3000ms | ~2ms |
| Storage (1M) | 200 MB | 5 MB |
| Memory (1M) | 100 MB | 5 MB |

Filter speed and search speed are design targets, not measurements — no benchmark harness
exists in this repo, and the only 1M-scale test mocks IndexedDB entirely and asserts a 500ms
ceiling. What has been measured is listed in the [technical specification](/docs/tech-spec#what-has-been-measured-or-shipped).

---

## Contributing

Want to help with development? See our [CONTRIBUTING.md](https://github.com/ignromanov/safe-unfollow/blob/main/CONTRIBUTING.md) guide.

### Priority areas for contributors
1. **Export customization** — choose which columns to include
2. **Upload UX** — mobile file picker hints
3. **Historical tracking** — Compare multiple data exports
4. **More languages** — Add translations for new languages
5. **Documentation** — Improve guides and examples

---

*This roadmap is a living document. Priorities may shift based on community feedback. All features maintain our core privacy principles.*
