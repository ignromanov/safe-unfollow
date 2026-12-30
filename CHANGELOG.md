# Changelog

All notable changes to Instagram Unfollow Tracker will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **A full-screen notice when the followers list looks incomplete.** It comes before the results,
  because people who do follow you can then be listed under "Not following back". "Show me how"
  opens the guide at the date-range step, and "Open results anyway" goes on and is remembered for
  that file. Files opened before this version do not show it.
- **The Pro sheet says so before payment.** Opened from the export or the cleanup limit on such a
  file, it warns that "Not following back" may include people who follow you.
- **Cleanup from any ready-made list.** Each ready-made list on `/results` now opens a cleanup
  queue of exactly its own people, in an order that fits the list, with the answer that fits it
  first: "Unfollowed", "Removed follower", "Followed" or the new "Request cancelled". The marks
  and the daily limit are shared by all lists, and "Back to results" opens the same list again.

### Fixed

- **A link to the guide did nothing while a file was open.** The upload page sent the reader back
  to the results before the guide could show. It now shows the guide first.
- **A new export can be uploaded without deleting the old one first.** After you say you requested
  a new file, the upload page stays open with a file already loaded. Cancelling that upload, or
  picking a wrong file, brings the earlier list back, and cleanup marks are kept.
- **The incomplete-list notice gave a wrong reason for an empty list.** It said the followers list
  begins later than the following list. It now says that older followers seem to be missing.
- **A page could stay a grey skeleton for a returning visitor.** With the app already cached,
  its script could start before the browser had read the whole page, find nowhere to attach,
  and give up without an error. It now waits for the page.
- **Followers could be listed as "Not following back" with no warning.** This happened when an
  export held fewer than 10 followers, as after a date range of a week or a month, or had no
  followers file at all. The first case now shows the "Your followers list looks incomplete"
  notice. The second now stops at the "Missing Followers Data" screen, which says how to request
  the export again.

## [1.9.3] - 2026-12-22

### Changed

- **Both Pro passes are on screen when the Pro sheet opens.** On a phone the choice
  between 30 days and 1 year sat below the fold, so the pay button showed one price and
  no sign of the other. The two passes are now side by side right above the button, and the
  30-day pass is selected first.

## [1.9.2] - 2026-12-21

### Changed

- **One-screen export guide** (#428). The eight-section guide is now four steps on one
  screen, the same on the landing page and on `/upload`. It asks for the full export and
  one setting: Date range set to All time. `/upload` shows one upload panel in every
  state, chosen before the first paint, so the old drop zone no longer flashes first. If you
  tell us you requested your export, this browser remembers it for 4 days and `/upload`
  shows where the file will appear, then a "your file is ready" panel when you come back.
  The rotating tips and the chips block are gone, and the "Open Meta account" button is
  now outlined. Old `?step=` links still work.
- The Privacy Policy now names every list the browser reads from the export, the part of the
  ZIP used for the fingerprint, and the record of your file request (#428), and says what an
  error event contains when a page fails (#429).
- The parser now counts every entry in the file when it tells you how many accounts could
  not be read, not only the distinct ones (#427).
- Records of files you opened more than 7 days ago, and half-written ones, are removed from
  this browser's storage (#427).
- Retrying the sample after a failed load no longer throws an unhandled error (#427).
- Updated dependencies (#430, #431, #432). Removed the unused `tailwindcss-animate`
  package and a dead copy of the badge styles (#427).

### Fixed

- Text taken from your archive no longer goes into error events or into the GitHub issue
  and copied error details. Parser messages now name a file without its folders and quote
  nothing from it (#429).

### Analytics

- `loading_tip_impression` is no longer sent, because the tips were removed (#428).
- `guide_requested` (with its source) and `upload_link_send` (with its method) are new,
  and Instagram links from the app now count as their own link type, `instagram_app` (#428).
- `upload_error_*` events no longer carry `error_message`. Their names, `file_size_mb`
  and `format` are unchanged (#429).

## [1.9.1] - 2026-12-17

### Added

- **Run your own copy with no keys** (#421). A build without a checkout URL used to have no
  export button, and its cleanup queue led to a payment that could not open. On localhost
  such a build now opens every feature and shows an "Own build" mark in the header. At any
  other address it keeps the free limits and links to safeunfollow.app. Our feedback form is
  hidden in both. Serve a copy over HTTPS: away from localhost, a browser cannot open an
  export over plain HTTP.

### Changed

- The Privacy Policy now says that we record roughly how long the Pro screen stays open and
  which pass is selected when you close it (#423).
- A live build that sells passes now stops with the name of the missing variable when a
  pass has no product id. Before, the pay button failed and told you to check your
  connection (#419).

### Analytics

- `pro_soon_expand`, sent once when you open the list of upcoming features on the Pro
  screen, with where the Pro screen was opened from (#420).
- `paywall_dismiss`, sent when you close the Pro screen, now also carries how long it was
  open, as a range in seconds (0-2, 3-9, 10-29 or 30+), and which pass was selected (#423).
- `cleanup_mark` is now sent as soon as you first leave the tab after marking accounts.
  Before, nothing was sent that way in the first minute, so short visits could go
  uncounted. What it contains has not changed (#422).

## [1.9.0] - 2026-12-15

### Added

- **Cleanup queue** (#409). Under the filters on `/results`, a card opens `/cleanup`, which
  shows the accounts in "Not following back" one at a time, oldest follow first. Each one
  gets Unfollowed, Keep or Later, with Blocked and Gone below them. You unfollow in Instagram
  yourself; the page only records what you did. Your marks are saved in this browser, stay after you
  upload a newer export, and are removed by Clear Data. The page is not offered on the
  sample.
- **Daily pace** (#409). Free lets you mark 10 Instagram actions a day (unfollows, blocks,
  follows and removed followers) against a recommended pace of 40 a day, or 5 against 20
  when the earliest follow date in your export is less than 180 days old. Keep, Gone and
  Later never count. Past the free amount the Pro
  screen opens; Pro removes the daily limit and asks once a day before going past the
  recommended pace.
- **Return question** (#409). After you open a profile from the queue or the list and come
  back, the page asks what you did with that account, for up to 10 minutes after you
  opened it.
- **Marked accounts in the list** (#409). Marked rows are hidden by default; "N marked"
  in the list header shows them with an Undo. Exports always include them.
- **Hints on the filters** (#392). Stat cards and filter chips say in plain words who is
  in each filter. One button hides all hints and the choice is remembered in this browser.
- **Export size before you download** (#413). The format dialog shows "10 of 1,284 in
  this list" for the free sample, and the receipt of a free sample leads with a button
  to the full export with Pro.

### Changed

- The "Unfollowed" filter is renamed "Unfollowed by you", "Pending (permanent)" is
  "Recent request", and the English stat card reads "Not Following Back" (#392).
- "Not following back" now counts an account that accepted your follow request and does
  not follow you back. It was left out when the request still sat in your export. It
  is checked on 14 real exports: before, 6 had the count short by 1 or 2, now none
  (#407). An export you uploaded earlier keeps its old count until you upload it again.
- The Pro screen preselects the 1-year pass (#409).
- The line "Free: the first 10 accounts" under the Export button is gone; the size
  now shows in the format dialog (#413).
- The Privacy Policy lists the saved marks and the hidden-hints choice among what the
  browser stores (#409, #392).
- The Privacy Policy now says that on desktop Google's consent tool checks whether an ad
  blocker is stopping the ads, lists more of what the browser stores, and corrects two
  sentences about what is sent (#415).

### Fixed

- A page opened directly after a new release no longer stays blank with a dead file
  drop when its script file has been replaced; the page reloads (#408).
- A file dropped on the upload area that is not a ZIP, such as `followers_1.html`,
  now gets the explanation instead of being ignored (#403).
- The filter sheet header no longer covers the first row (#392).
- Guide poster images are kept out of image search (#405).
- `/policy` now leads to the Privacy Policy instead of a 404 (#415).

### Analytics

- New events, with no usernames, no dates and no file contents:
  `cleanup_mark` (how many accounts you mark in a visit by mark type, marks in the last
  7 days as a range, whether any were made yesterday, how often the queue's questions are
  shown and answered, and whether the earliest follow date in the export is less than
  180 days old), `cleanup_quota_reached` and `cleanup_marked_toggle` (#409);
  `cleanup_open`, sent when you open the queue from its card on `/results`, with which of
  the two cards it was;
  `filter_hints_toggle`, sent when you press the hints button (#392). Opening the Pro
  screen from a free sample's receipt adds `after_save` to the Pro screen and checkout
  events (#413). Section 2.1 of the Privacy Policy describes what is collected by kind.
- The tab-hidden summary of profile clicks is now sent at most once a minute, not on
  every click (#403).

## [1.8.1] - 2026-12-02

### Changed

- The guide to the Instagram export (`/docs/instagram-export`) now opens with what to
  do if you already have `followers_1.html` or `followers_1.json`, explains where the
  files sit in the archive, and its JSON examples match a real export (#379, #385).
- Search results, link previews and the installed app name the site SafeUnfollow.app,
  and the docs call the product SafeUnfollow (#379, #381). The Terms and the Privacy
  Policy use the same name; the Terms reserve both SafeUnfollow and SafeUnfollow.app
  as trademarks.
- New preview images: one for search results and a renamed social card, so link
  previews stop showing the old one (#377).
- Text has more contrast, controls on phones are at least 44px tall, and dialogs,
  sheets and right-to-left layouts in Arabic are made consistent (#386, #388).

### Fixed

- With a language chosen in the switcher, `/privacy` and `/terms` no longer reload
  endlessly, and the English-only guide pages no longer answer 404 (#389).
- An address with a trailing slash now redirects permanently to the address without
  it (#381).
- iPhone requests for app-icon variants, made when sharing or adding to the home
  screen, get the icon instead of a 404 (#383).

## [1.8.0] - 2026-12-01

### Changed

- Pro replaces the one-time export (#373). Pro is a pass paid once for 30 days or
  one year; it never renews. It unlocks the complete export file, and in the
  browsers where it is active no ad script, consent tool or Google Analytics loads,
  on the app and on `/docs` alike (#359, #360). The analysis stays free in full.
- A Pro button in the header opens one Pro screen, which also shows whether Pro is
  active; when a pass ends, a banner says so until it is dismissed (#362). A key is checked at most
  once a day and keeps working offline for seven days (#350).
- Every Download asks for a format first — CSV, JSON or HTML report. The free sample
  is the first 10 accounts in any format (#367).
- Anyone who bought the one-time export keeps the terms it was sold under, including
  its 30-day refund window. Their key does not expire, now includes every Pro
  feature, and works in up to 30 browsers (#370, #371, #372).
- The Terms and the Privacy Policy describe Pro passes, the 14-day refund, and what
  Dodo Payments receives when a key is activated or checked (#370).
- `/results` and `/sample` show a loading state while counts and the list are read,
  instead of zeros or the unfiltered list (#365).
- The homepage loads about 40% less JavaScript up front (#364).

### Analytics

- New events record where the Pro screen was opened from and which pass is
  checked out. A `pro_visit` event marks each visit by a browser with Pro, with
  the pass type and roughly how many days passed since the previous one; no key,
  purchase date or export content is sent (#361).

### Fixed

- Clearing your data now waits for the browser to finish deleting it, and says so
  if it cannot, instead of showing results for a file that is gone (#368).
- The app's structured data points its release notes at `/docs/roadmap` and its
  author at the canonical person record (#355, #357).

## [1.7.1] - 2026-11-19

### Changed

- SafeUnfollow is now licensed under the GNU AGPL-3.0-only (#332). Versions up to
  and including 1.7.0 remain available under MIT.
- A new logo, app icons and social preview image (#351).
- The badge above the homepage headline names follow dates and HTML & JSON exports,
  in all ten languages.
- The release history on `/docs/roadmap/` covers 1.6.0 to 1.7.1, and the app's
  structured data links to it (`releaseNotes`) and lists follow dates and HTML &
  JSON exports among its features.
- The donation links are gone from the app (#342).
- When the browser is machine-translating the page into a language SafeUnfollow
  ships, it offers its own translation instead (#338).
- Clicking a stat card on `/results` now switches to that filter rather than
  adding it to the ones already on (#334).
- The export guide says that Meta preselects "Last year" on the date-range step,
  so the reader knows to change it (#328).

### Analytics

- New events record which filters are applied and how many accounts each step
  leaves, how long a `/results` visit lasts, and how many profiles are opened
  from it (#329, #330, #331).
- Events are checked against an allowlist before they are sent. The upload event
  no longer carries a prefix of the file's hash, and the browser no longer keeps
  the time of the last upload (#349).
- The old sampled web-vitals event is retired; page performance is reported
  once per page load (#348).

### Fixed

- Picking a single `.html` or `.json` file instead of the ZIP now explains how to
  get back to the archive, in all ten languages (#334).
- HTML exports in German, Russian, Ukrainian, Polish, Czech and Greek date their
  entries with the month name as it is written next to a day; those dates are
  now read (#334).
- The touch upload button keeps working while Chrome translates the page (#335),
  and page translators no longer rewrite usernames on `/results` (#337).
- If the paywall fails to load, the page reloads quietly and reopens it (#336).
- An ad can no longer widen the upload screen (#339), and the language hint sits
  clear of the anchor ad on phones (#341).
- Lighter images, smaller pre-rendered pages and no duplicate offline-cache
  entries (#326); build manifests are no longer uploaded as public assets (#340).

## [1.7.0] - 2026-11-09

### Added

- Follow dates: each row on `/results` says when you followed the account or
  when it followed you, and the CSV and JSON export carry them (#287, #288, #295).
  _Omitted from this entry when 1.7.0 was released; added 2026-11-19._
- The export is a readable HTML report, and the free sample is that report with
  every count and the first 10 accounts (#299, #301, #304, #308).
  _Omitted from this entry when 1.7.0 was released; added 2026-11-19._
- Search engines and AI assistants get one description of SafeUnfollow on every
  indexable page: the app, its founder, and the profiles that name it (GitHub,
  Crunchbase, Product Hunt, the Zenodo DOI, Instagram, YouTube, TikTok). It states that
  SafeUnfollow.app is not affiliated with safeunfollow.com or with any browser
  extension named SafeUnfollow.
- The FAQ answers how SafeUnfollow.app relates to those two names, in all ten
  languages. Every question on `/docs/faq` but one is now marked up for machines
  exactly as it reads on the page; the exception, "Is it safe?", has its own page.
- The Instagram export guide (`/docs/instagram-export`) names the files in the
  archive that SafeUnfollow reads and says what each one holds, for JSON and HTML
  exports alike.

### Changed

- The privacy policy and the terms have one address each, `/privacy` and
  `/terms`. Their nine localized addresses redirect there permanently; the text,
  which was only ever in English, is unchanged.
- Copy that asked you to upload your export and also said it is never uploaded
  now says what it means: you pick the file, and it is never sent to a server.

### Fixed

- The sitemap dates each page by when its content changed, not by the day of the
  last deploy.
- Crawlers are asked to skip `/results` and `/sample`, which hold no content
  until you load an export.

## [1.6.0] - 2026-09-08

First tagged release. Everything from 0.x through 1.5.0 shipped continuously to
production and was never tagged, so there is no commit range this entry could
summarise honestly — the per-change history is in the repository's commits, and
this entry deliberately does not backfill eight months of it.

What the release itself is for: the repository can now be cited. Before it, the
project named itself four ways and stated three versions at once, and a Zenodo
DOI is minted from the release event and never re-minted.

### Added

- `CITATION.cff`, and a gate deriving its version, repository, site and licence
  from `package.json` instead of a second hand-typed copy (#226).

### Fixed

- The README stopped stating design targets as measurements: figures with no
  derivation in the repository (`40x`, `75x`, `32x`, `5ms at 1M`), an account
  limit described as unlimited, and a test count off by 2.5x (#227).
- The language list disagreed with `src/config/languages.ts` in both directions
  — Hindi named, French missing — past a gate that compared the count and not
  the members (#227).
- README and `docs/faq.md` stopped denying data collection the instrumentation
  performs: `account_count` leaves from eight call sites and `file_size_mb` from
  two (#228).

## [1.5.0] - 2026-01-14

### Added

- **i18n Meta Tags Localization**: Dynamic title/description per language
  - og:locale localization (es_ES, ru_RU, de_DE, ar_SA, etc.)
  - og:locale:alternate for all supported languages
  - Localized OG images with `?lang=` parameter
- **Arabic Language (RTL)**: 10th language with full RTL support
- **System Theme Toggle**: 3-way theme (light/dark/system)
- **Error Handling**: ErrorBoundary, 404 page, RouteErrorPage
- **Rescue Plan Banner**: Collapsible banner with progressive disclosure

### Changed

- Language now determined from URL (single source of truth)
- LanguageSwitcher uses full page reload for correct SSG meta
- Centralized language config in `src/config/languages.ts`

### Fixed

- React hooks order violation in rescue-plan component
- Turkish Unicode characters for brand consistency
- Hydration mismatch in useI18nReady hook

## [1.4.0] - 2026-01-12

### Added

- **Wizard Improvements**: Calendar reminder, deep links (`/wizard/step/N`)
- **GitHub Link**: Source code link in footer
- **Page Loading States**: Skeleton loaders for better UX

### Changed

- Removed V2 architecture (steps, journey state)
- Renamed HeaderV2 to Header
- Migrated from pnpm to npm

### Fixed

- Navigation to use path-based URLs
- CSP for BuyMeCoffee widget and Facebook Meta Pixel

## [1.3.0] - 2026-01-11

### Added

- **SSG with Path-based Routing**: 80 pre-rendered pages (10 languages × 8 routes)
- **Web Worker Filtering**: IndexedDBFilterEngine off main thread via Comlink
- **PWA Support**: vite-plugin-pwa with 176 precached entries
- **Self-hosted Fonts**: @fontsource for Inter and Plus Jakarta Sans (LCP -400ms)
- **Dynamic OG Images**: @vercel/og Edge Function for social sharing
- **BreadcrumbSchema**: JSON-LD for rich SERP display
- **Comprehensive SEO Audit**: P0/P1/P2 optimizations for Product Hunt launch

### Performance

- INP improved: 350ms → 180ms (Web Worker)
- LCP improved: -400ms (self-hosted fonts)
- Bundle reduced: -12KB (dynamic i18n, Radix chunks)

## [1.2.0] - 2026-01-10

### Added

- **9 Languages**: Spanish, Russian, German, Portuguese, Turkish, Hindi, Indonesian, Japanese
- **Automatic Language Detection**: Browser language detection with SEO hreflang tags
- **FAQ Section**: 7 FAQs with Schema.org FAQPage structured data
- **HowTo Section**: 10-step guide with Schema.org HowTo markup

### Changed

- Improved test coverage from 78% to 92%
- Added comprehensive i18n test suite

## [1.1.0] - 2026-01-07

### Added

- **Sample Data Mode**: Try without uploading personal data (`/sample` route)
- **Diagnostic Error Screen**: Rich error UI for upload failures with specific fix instructions
- **Guided Journey Flow**: Hash navigation with mobile optimization
- **BuyMeACoffee Widget**: Donation support integration

### Changed

- Redesigned FilterChips, Footer, FAQ, HowTo components
- Updated color palette and typography
- Added tracking opt-out for analytics

### Fixed

- Smart error diagnostics for JSON format issues
- Memory leaks in component lifecycle

## [1.0.0] - 2025-10-09

### Added

- **IndexedDB v2 Architecture**: Complete rewrite with columnar storage
  - 40x space reduction (1M accounts: ~5 MB vs ~200 MB)
  - Bitset-based filtering using FastBitSet.js
  - Lazy loading with TanStack Virtual
  - Trigram/prefix search indexes
  - Web Worker integration for background processing

- **Modern UI Framework**: Migrated to shadcn/ui and Tailwind CSS
  - Radix UI component primitives for accessible UI
  - OKLCH color system for consistent theming
  - `next-themes` for seamless theme management
  - `lucide-react` for consistent icon system
  - Reduced bundle size and improved customizability

- **Enhanced Component Architecture**: Modular and maintainable components
  - `AccountListSection` and `AccountListVirtualList` for better organization
  - Dedicated `Header`, `Footer`, `Logo`, `HelpButton` components
  - `ProgressBar`, `SkeletonLoader`, `ScrollToTop` for better UX
  - `FileUploadSection` with improved drag & drop

- **Development Infrastructure**:
  - Husky git hooks for pre-commit and pre-push quality checks
  - Comprehensive `npm run code:check` command
  - Automated unused exports detection
  - New GitHub Actions workflow for code quality
  - ESLint flat config with modern best practices

- **Documentation**:
  - `INDEXEDDB_ARCHITECTURE.md` - Complete technical documentation
  - `FILTER_OPTIMIZATION.md` - Performance optimization guide
  - `CLAUDE.md` - Claude Code integration guide
  - `.claude/` directory with project prompts and commands
  - Comprehensive user guides (FAQ, troubleshooting, accessibility)

### Changed

- **Storage**: Migrated from localStorage to IndexedDB v2
- **State Management**: Refactored Zustand store to keep under 1KB (UI state only)
- **Components**: Updated all components to work with lazy-loaded data
- **Search**: Improved with trigram/prefix indexes for instant results
- **Testing**: Expanded to 98% coverage with 151 tests passing

### Removed

- Mantine UI dependencies (`@mantine/core`, `@mantine/hooks`, `@mantine/notifications`)
- `DataDownloadInstructions.tsx` component (consolidated into modal)
- Custom `useDebounce.ts` hook (using `use-debounce` library)

### Performance

> Added 2026-11-09: the figures in this section and the "40x space reduction" above were
> design targets, never measured end to end. 1.6.0 retracted them from the README. The one
> measured 1M figure, with its method and limits, is in `docs/tech-spec.md` under
> "What has been measured or shipped".

- Filter speed (1M accounts): **2-5ms** (was ~150ms) - **75x faster**
- Search speed (indexed): **~1ms** (was ~3000ms) - **100x faster**
- Storage size (1M accounts): **~5 MB** (was ~200 MB) - **40x smaller**
- Memory usage: **~5 MB** (was ~100 MB) - **20x less**
- Scrolling: **60 FPS** with virtualization

## [0.9.0] - 2024-12-15

### Added

- Initial public release
- ZIP file upload and parsing
- Badge-based filtering system
- Real-time search functionality
- Dark mode support
- Responsive design
- 100% local processing (no server communication)

### Features

- Unfollow tracking
- Mutual follower analysis
- Smart badge categorization
- Direct Instagram profile links
- Sample data for testing

---

**Legend**:

- `Added` for new features
- `Changed` for changes in existing functionality
- `Deprecated` for soon-to-be removed features
- `Removed` for now removed features
- `Fixed` for any bug fixes
- `Security` for vulnerability fixes
- `Performance` for performance improvements
