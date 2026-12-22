---
title: "How SafeUnfollow Works: Unfollow Tracker Architecture"
description: 'How the tracker works: 100% local processing, IndexedDB columnar storage, BitSet filtering, and how it is built to hold 1M+ accounts.'
last_updated: 2026-12-22
---

# Technical Specification

**Version:** 1.9.3

## 1. Project Overview

### Goal
A privacy-focused, local web application that analyzes Instagram Data Download (ZIP) files to provide insights into follower relationships without requiring Instagram authentication or sending data to external servers.

### Core Features
- **Unfollow tracking**: Identify users you follow who don't follow back
- **Follower analysis**: Find users who follow you but you don't follow back
- **Smart badges**: Categorize accounts (mutuals, close friends, restricted, etc.)
- **Lightning search**: trigram/prefix indexes, designed for sub-2ms search at 1M+ accounts (design target — see §5)
- **Advanced filtering**: BitSet-based filtering designed to stay interactive for any badge combination
- **Direct profile links**: Click to open Instagram profiles in new tabs

### Privacy Principles
- **100% local processing**: All data processing happens in the browser
- **No Instagram login**: Uses official Instagram data export only
- **Open source**: AGPL-3.0 license, full transparency and auditability
- **Optional analytics**: Self-hosted Umami and pageview-only Google Analytics 4 (disabled via "Don't Track Me")

---

## 2. Technical Architecture

### Frontend Stack
| Technology | Purpose |
|------------|---------|
| **React 18** | UI framework with hooks and functional components |
| **TypeScript** | Strict mode, zero `any` types |
| **Vite** | Build tool and development server |
| **vite-react-ssg** | Static Site Generation (page count derived in `src/routes.tsx`) |
| **shadcn/ui** | Composable UI components built on Radix UI |
| **Tailwind CSS** | Utility-first styling with OKLCH color system |
| **Zustand** | Lightweight state management (<1KB UI state only) |
| **i18next** | Internationalization (10 languages) |

### Data Storage & Processing
| Technology | Purpose |
|------------|---------|
| **IndexedDB v2** | Columnar storage (design target: ~40x smaller than row-based) |
| **FastBitSet.js** | Bitwise filtering, 1 bit per account per badge (design target: ~32x vs boolean arrays) |
| **Comlink** | Type-safe Web Worker communication |
| **TanStack Virtual** | Virtual scrolling, renders only the visible window (design target: 60 FPS at 1M+ items) |
| **Web Workers** | Filtering runs off the main thread via Comlink |

### Build & Deployment
| Technology | Purpose |
|------------|---------|
| **Cloudflare Workers** | Static-asset hosting (`wrangler.jsonc`, `public/_headers`, `public/_redirects`) |
| **vite-plugin-pwa** | Installable PWA; precaches icons only (see §11) |
| **@fontsource** | Self-hosted fonts (Inter, Plus Jakarta Sans) |

### Testing & Quality
| Technology | Purpose |
|------------|---------|
| **Vitest** | Fast unit testing — `npm run test` reports the current count |
| **React Testing Library** | Component testing |
| **@vitest/web-worker** | Web Worker testing |
| **Coverage gates** | 85% statements/lines, 80% branches/functions (`vitest.config.ts`) |
| **ESLint** | Code quality (zero warnings) |
| **Husky** | Git hooks for quality gates |

---

## 3. State Management

### Zustand Store (<1KB constraint)
```typescript
interface AppState {
  // Filter state
  filters: Set<BadgeKey>;
  setFilters: (filters: Set<BadgeKey>) => void;

  // Upload state
  uploadStatus: 'idle' | 'loading' | 'success' | 'error';
  uploadError: string | null;
  currentFileName: string | null;

  // File metadata (NOT account data)
  fileMetadata: FileMetadata | null;
  fileDiscovery: FileDiscovery | null;
  parseWarnings: ParseWarning[];

  // Language (persisted; the URL stays the rendering source of truth)
  language: SupportedLanguage;
  setLanguage: (language: SupportedLanguage) => void;

  // Hydration
  _hasHydrated: boolean;
}
```

**Critical Constraints:**
- ❌ NO account data arrays in store
- ❌ NO arrays >10 items
- ❌ NO parsed data of any kind
- ⚠️ `language` is a saved preference only; the URL decides what renders
- ✅ If store >1KB, architecture is broken

### Language Detection (URL as Source of Truth)
```typescript
// src/config/languages.ts
export const SUPPORTED_LANGUAGES = ['en', 'ar', 'de', 'es', 'fr', 'id', 'ja', 'pt', 'ru', 'tr'];
export const RTL_LANGUAGES = ['ar'];

export function detectLanguageFromUrl(): SupportedLanguage {
  const pathname = window.location.pathname;
  const match = pathname.match(/^\/(ar|de|es|fr|id|ja|pt|ru|tr)(\/|$)/);
  return match ? match[1] as SupportedLanguage : 'en';
}
```

---

## 4. IndexedDB v2 Architecture

### Database: `instagram-tracker-v2`

| Store | Purpose | Key |
|-------|---------|-----|
| **files** | File metadata registry | `hash` |
| **columns** | Username/href as packed Uint8Arrays | `${hash}:${column}` |
| **bitsets** | Badge presence (1-bit per account) | `${hash}:${badge}` |
| **timestamps** | Declared and unused; follow dates are stored in **columns** | — |
| **indexes** | Trigram/prefix search indexes (3-day TTL) | `${hash}:search` |

### Data Flow
```
Upload ZIP
    ↓
Parse Worker (Web Worker)
    ├── Extract ZIP (JSZip)
    └── Parse JSON or HTML files
    ↓
IndexedDB Service
    ├── Pack columns (Uint8Array)
    └── Write columns and bitsets in one transaction
    ↓
Background: Build search indexes (trigram + prefix)
    ↓
Zustand: uploadStatus = 'success'
```

### Filter Flow (via Web Worker)
```
FilterChips.onClick(badge)
    ↓
useFilterWorker.filterToIndices(query, filters)
    ↓
Web Worker (filter-worker.ts via Comlink)
    ├── Load bitsets (cached)
    ├── Intersect bitsets (FastBitSet.intersection)
    └── Apply search if query
    ↓
Result: number[] indices
    ↓
TanStack Virtual: render visible items (~20)
    ↓
useAccountDataSource: lazy load accounts by indices
```

---

## 5. Performance Specifications

### Benchmarks (1M accounts)

These are design targets, not measurements: no benchmark harness exists in this repository,
and the only 1M-scale test (`IndexedDBFilterEngine.test.ts`) mocks the whole IndexedDB layer
and asserts a 500ms ceiling — it measures in-memory bitset iteration, not storage. What IS
true: the engine is built and unit-tested against a 1M-account bitset.

| Metric | Target |
|--------|--------|
| Filter (single badge) | under 10 ms |
| Filter (3 badges) | under 10 ms |
| Search (indexed) | under 5 ms |
| Storage | under 20 MB |
| Memory (runtime) | under 20 MB |
| INP | under 200 ms |
| LCP | under 2.5 s |

### What has been measured or shipped

Each row is a claim we make elsewhere, with how it was established and what it does not cover.

| Claim | Method | Source | Date | Limitations |
|---|---|---|---|---|
| Tested on a synthetic export of 1,000,000 accounts: about 21 seconds from choosing the file to results, in desktop Chrome | Chrome DevTools Performance trace of the production site, from the file being chosen (71.3 s) to `/results` rendering (about 92.5 s) | One recorded run on a MacBook Pro 16" (Intel Core i9, 32 GB), Chrome 156; synthetic export of 500,000 following and 450,000 followers | November 2026 | One run, one desktop, one browser. Synthetic data, generated to the parser's schema. No phone has run it. Peak page heap was 598 MB, and worker memory may not be included |
| Reads both JSON and HTML exports | The parser reads `.html` files through a built-in converter | [PR #152](https://github.com/ignromanov/safe-unfollow/pull/152) | 2026-08-29 | JSON is read most reliably; an unusual HTML export can fail |
| Shows the follow date the export recorded | Dates are read from the export's own `timestamp` fields | [PR #288](https://github.com/ignromanov/safe-unfollow/pull/288) | 2026-10-25 | Only what the file recorded; no date is inferred |
| Open source (AGPL-3.0), archived with a DOI | Each release is deposited on Zenodo | [doi.org/10.5281/zenodo.22663615](https://doi.org/10.5281/zenodo.22663615) | since 2026-09-08 | The DOI always resolves to the newest version |
| Available in 10 languages | The locale list the build prerenders | `src/config/languages.ts` | current | Legal pages are in English only |
| Every badge and filter is free at any export size | Only saving the full list as a file is paid | `src/lib/export/` | current | Exporting the full list takes Pro, a one-time payment for 30 days or a year at one price worldwide, shown in the buyer's currency |

### Optimization Strategies
- **Columnar storage**: packed columns instead of rows (design target: ~40x smaller)
- **BitSet filtering**: 1 bit per account per badge (design target: ~32x vs boolean arrays)
- **Web Workers**: Filter operations off main thread
- **Virtual scrolling**: Render only ~20 visible items
- **LRU caching**: 500 accounts per slice, 20 slices max
- **Trigram indexes**: O(1) search vs O(n) linear scan

---

## 6. Internationalization (i18n)

### Supported Languages (10)

| Language | Code | RTL | Locale |
|----------|------|-----|--------|
| English | en | — | en_US |
| Español | es | — | es_ES |
| Русский | ru | — | ru_RU |
| Deutsch | de | — | de_DE |
| Português | pt | — | pt_BR |
| Türkçe | tr | — | tr_TR |
| Bahasa Indonesia | id | — | id_ID |
| 日本語 | ja | — | ja_JP |
| العربية | ar | ✅ | ar_SA |
| Français | fr | — | fr_FR |

### SSG Architecture
- **Pre-rendered pages**: derived, never written down on this page. `src/routes.tsx` states the
  shape — the static routes, once per supported language — and
  `src/__tests__/docs/architecture-facts.test.ts` computes the number from it. The last audit found
  this count copied into six documents with four different values, and it dropped by more than
  half when the wizard step routes stopped being pages (GH#102)
- **Path-based routing**: `/es/upload`, `/ar/results`, etc.
- **Localized meta tags**: Dynamic title/description per language
- **hreflang tags**: SEO optimization for language variants
- **Full page reload on language change**: Ensures correct SSG meta

---

## 7. File Structure

```
src/
├── core/                 # Domain logic
│   ├── types.ts          # Core types (Account, BadgeKey, etc.)
│   ├── badges/           # Badge computation logic
│   └── parsers/          # Instagram ZIP parsing
├── lib/                  # Infrastructure
│   ├── store.ts          # Zustand (UI state only!)
│   ├── indexeddb/        # Columnar storage, bitsets
│   ├── filtering/        # BitSet filter engine
│   └── search-index.ts   # Trigram/prefix indexes
├── config/               # Configuration
│   └── languages.ts      # Language config (single source of truth)
├── hooks/                # React hooks
│   ├── useInstagramData.ts
│   ├── useAccountFiltering.ts
│   ├── useAccountDataSource.ts
│   ├── useFilterWorker.ts      # Web Worker hook
│   ├── useLanguageFromPath.ts  # Sync language from URL
│   └── useLanguagePrefix.ts    # Get language prefix for nav
├── workers/              # Web Workers
│   └── filter-worker.ts  # IndexedDBFilterEngine (Comlink)
├── pages/                # SSG page components
│   ├── HomePage.tsx      # / route
│   ├── UploadPage.tsx    # /upload route (the guide opens here)
│   ├── ResultsPage.tsx   # /results route
│   └── ...               # 7 pages total
├── components/           # UI components
│   ├── ui/               # shadcn/ui primitives
│   ├── Layout.tsx        # Root layout (ThemeProvider, Header, Footer)
│   └── *.tsx             # App components
├── locales/              # i18n translations
│   ├── en/               # English
│   ├── es/               # Spanish
│   └── ...               # 10 languages
├── routes.tsx            # SSG route definitions
├── main.tsx              # ViteReactSSG entry point
└── __tests__/            # Tests (mirror structure)
```

---

## 8. Data Schema

### Input Format (Instagram Data Download)
```
connections/followers_and_following/
├── following.json              # Accounts you follow
├── followers_1.json            # Your followers (may be split)
├── close_friends.json          # Close friends list (optional)
├── pending_follow_requests.json    # Pending requests (optional)
├── recently_unfollowed_profiles.json  # Recently unfollowed (optional)
└── restricted_profiles.json    # Restricted accounts (optional)
```

### Core Calculations
- **Set A**: Usernames you follow (from `following.json`)
- **Set B**: Usernames who follow you (from `followers_*.json`)
- **Not following back**: A − B
- **Not followed back**: B − A
- **Mutuals**: `A ∩ B`

---

## 9. Browser Compatibility

### Supported Browsers
- **Chrome**: 90+ (recommended)
- **Firefox**: 88+
- **Safari**: 14+
- **Edge**: 90+

### Required Features
- ES2020+ support
- IndexedDB
- Web Workers
- Service Workers (for PWA)
- CSS Grid/Flexbox

---

## 10. Security Considerations

### Client-Side Security
- **Input validation**: Sanitize all user inputs
- **XSS prevention**: HTML is injected only from this repository's own markdown, rendered at build time
- **Content Security Policy**: A CSP header limits which hosts scripts, frames and requests can use

### Data Privacy
- **The export is never transmitted**: parsing and filtering run entirely in the browser
- **Optional analytics**: Self-hosted Umami (never receives usernames or the export file) and pageview-only Google Analytics 4 (Google Signals off)
- **Cookies**: theme preference, Google Analytics `_ga` visit cookies (consent-gated in EEA/UK/CH and cleared on opt-out), and — once the visitor consents — Google's advertising and
  consent cookies. None of them can reach the Instagram export, which never leaves the device
- **Secure defaults**: Privacy-first configuration

---

## 11. PWA Configuration

### Workbox Strategy
- **Precache**: icons and the manifest only — `globPatterns` in `vite/pwa-config.ts` decides, and it deliberately excludes `assets/**`
- **Runtime caching**: NetworkFirst for HTML pages (3 s timeout), StaleWhileRevalidate for JS/CSS/fonts once fetched
- **Offline fallback**: none — a route keeps working with the network off only after it has already been opened and its chunks fetched; a cold start needs a connection

### Manifest
```json
{
  "name": "SafeUnfollow.app",
  "short_name": "SafeUnfollow",
  "start_url": "/",
  "display": "standalone",
  "theme_color": "#4E7EF5"
}
```

---

## 12. Development Commands

```bash
npm run dev          # Dev server (http://localhost:5173)
npm run build        # Production build (SSG)
npm run test         # Run tests (Vitest)
npm run test:coverage # Tests with 85% threshold
npm run lint:strict  # ESLint (zero warnings)
npm run type-check   # TypeScript validation
npm run code:check   # lint:strict + type-check
```

---

*This specification reflects v1.9.3 architecture. See CHANGELOG.md for version history.*
