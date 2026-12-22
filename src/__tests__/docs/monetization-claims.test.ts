import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { describe, expect, it } from 'vitest';

import { PrivacyPolicy } from '@/components/PrivacyPolicy';
import { SUPPORTED_LANGUAGES } from '@/config/languages';
import { formatPassPrice } from '@/lib/export/pro-plans';

import { docsPaths } from '../../../scripts/docs-paths';
import { shippedNoindexRoutes } from '../../../scripts/noindex-routes';

const DOCS_ROOT = join(process.cwd(), 'docs');

function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return entry === 'assets' ? [] : markdownFiles(full);
    return full.endsWith('.md') ? [full] : [];
  });
}

const DOCS = markdownFiles(DOCS_ROOT).map(path => ({
  name: relative(DOCS_ROOT, path),
  text: readFileSync(path, 'utf-8'),
}));

/**
 * `public/llms.txt` lives outside `docs/`, so it is invisible to every `DOCS`-scoped check
 * below unless explicitly added. Read once, here, so both the pre-existing language-count
 * gate and the llms.txt-specific describe block near the end of this file see the same text.
 */
const LLMS_TXT_PATH = join(process.cwd(), 'public', 'llms.txt');
const LLMS_TXT_EXISTS = existsSync(LLMS_TXT_PATH);
const LLMS_TXT_TEXT = LLMS_TXT_EXISTS ? readFileSync(LLMS_TXT_PATH, 'utf-8') : '';

/**
 * `README.md` lives in the repository root, so it is invisible to every `DOCS`-scoped check
 * in this file — measured 2026-09-08, while scoping the first Zenodo DOI: its badge row said
 * `Free-Forever` seven weeks after that wording was retired, and its comparison table said
 * `Free forever` again, both past a gate written to ban exactly that phrase.
 *
 * A stale docs page is read by a sceptical visitor. A stale README is read by a visitor AND
 * copied verbatim into a Zenodo record and a Software Heritage snapshot, neither of which can
 * be rewritten. Same shape as `public/llms.txt` above: read once, added as a subject to the
 * checks that should see it, not to `DOCS` — it carries no front matter and is not a docs page.
 */
const README_TEXT = readFileSync(join(process.cwd(), 'README.md'), 'utf-8');

/**
 * Extract rendered block text from static HTML so Prettier line-wrapping in JSX
 * cannot move a qualifier outside `qualificationWindow()` (GH#232).
 *
 * Each leaf block element becomes its own line. When a `<p>` ends with `:` and is
 * immediately followed by a `<ul>` or `<ol>`, its line also carries the list items
 * joined with `; ` so intro clauses like "we never collect:" keep their stated
 * subjects, while every `<li>` is still emitted separately on its own line so no
 * item can shield a blanket claim in a sibling item.
 */
const BLOCK_ELEMENT_TAGS = new Set([
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'P',
  'LI',
  'DT',
  'DD',
  'BLOCKQUOTE',
  'TD',
  'TH',
  'BUTTON',
]);

const CONTAINER_TAGS = new Set([
  'ARTICLE',
  'SECTION',
  'HEADER',
  'FOOTER',
  'MAIN',
  'ASIDE',
  'NAV',
  'DIV',
  'UL',
  'OL',
  'DL',
]);

function extractRenderedBlocks(html: string): string {
  const root = document.createElement('div');
  root.innerHTML = html;
  const lines: string[] = [];

  const hasBlockDescendant = (el: Element): boolean =>
    Array.from(el.children).some(
      child =>
        BLOCK_ELEMENT_TAGS.has(child.tagName) ||
        CONTAINER_TAGS.has(child.tagName) ||
        hasBlockDescendant(child),
    );

  const walk = (node: Element): void => {
    for (const child of Array.from(node.children)) {
      if (BLOCK_ELEMENT_TAGS.has(child.tagName)) {
        const text = collapse(child.textContent ?? '');
        if (!text) continue;

        if (
          child.tagName === 'P' &&
          text.endsWith(':') &&
          child.nextElementSibling &&
          (child.nextElementSibling.tagName === 'UL' || child.nextElementSibling.tagName === 'OL')
        ) {
          const items = Array.from(child.nextElementSibling.querySelectorAll(':scope > li'))
            .map(li => collapse(li.textContent ?? ''))
            .filter(Boolean);
          lines.push(items.length > 0 ? `${text} ${items.join('; ')}` : text);
        } else {
          lines.push(text);
        }
      } else if (hasBlockDescendant(child)) {
        walk(child);
      } else {
        const text = collapse(child.textContent ?? '');
        if (text) lines.push(text);
      }
    }
  };

  walk(root);
  return lines.join('\n');
}

const PRIVACY_POLICY_TEXT = extractRenderedBlocks(
  renderToStaticMarkup(createElement(PrivacyPolicy, { onBack: () => {} })),
);

/**
 * Claims that were true when written and stopped being true without anyone
 * editing the sentence.
 *
 * This is not hypothetical. `84b0cca` had to correct a footer that still said
 * the tool was ad-free eleven days after AdSense went live, and this same
 * roadmap went on claiming "No ads or sponsored content" for longer. A docs
 * page is exactly where a sceptical reader goes to check a promise, so a stale
 * promise there costs more than the revenue that broke it.
 *
 * A blanket denial is banned rather than policed: if a future page needs to say
 * something precise about ads — which surface, which vendor, what they receive —
 * it can, and this test will not object. What it refuses is the sweeping version
 * that goes false the moment any surface is sold.
 *
 * Two entries below carry a bounded gap instead of a literal adjacent phrase,
 * and both exist because of the same class of bug: **an adjacency assumption**
 * — a pattern written as if the words it hunts always sit next to each other,
 * when the copy that actually ships puts something between them. Two instances
 * are on record so far, and the next person adding a pattern here should check
 * for a third before trusting a literal phrase:
 *
 * 1. Negation split from its noun. `/no paywalls?/i` did not match `en/faq.json`
 *    saying "includes no subscriptions, paywalls, or hidden limits" — "no" and
 *    "paywalls" are three words apart. What actually caught that instance was
 *    the archived-string check below (`ARCHIVED_FALSE_FAQ_FREE_ANSWER`), not
 *    this regex, so the four `NEGATION`-based patterns below are closing the
 *    gap after the fact, not proof it is closed for good — a different noun
 *    order, or a negation synonym not in the list, can still slip past.
 * 2. Phrase split by a separator. `/free forever/i` did not match `en/hero.json`
 *    saying "Completely Free • Forever" — a bullet, not a space, sits between
 *    the words. `PHRASE_GAP` closes that one specifically.
 *
 * Both gaps stop at a sentence-ending period so "no ads. $7 unlocks the
 * export." can't bridge two unrelated clauses into a false hit — `NEGATION`'s
 * 60-character bound covers a full negated clause; `PHRASE_GAP`'s 20 is picked
 * to cover " • ", " — " and ", " (2-3 characters) without reaching across an
 * unrelated sentence. That width also catches `docs/roadmap.md` saying
 * "free in full, forever" — a *true* statement (analysis free forever, export
 * paid once) that the pattern cannot tell apart from a blanket one. That is a
 * known false positive, left as a documented limit rather than a narrower
 * bound chosen to make it disappear — narrowing here to dodge one clause would
 * just as easily reopen the "Free • Forever" gap this pattern exists to close.
 *
 * `remains completely free` stays a literal phrase, unwidened: it is written as
 * a sentence clause ("X remains completely free"), not a short badge/tag label
 * like "Free • Forever", and nothing in the corpus splits it with a separator.
 * If that changes, apply the same `PHRASE_GAP` treatment — don't widen it on
 * spec for symmetry with no example driving it.
 *
 * What no pattern here attempts: `en/common.json`'s `cta.tagline`, "100% Free •
 * No Login • Privacy First", contains no "forever" and matches nothing above.
 * Widening anything to catch bare "free" would also flag the many places this
 * project truthfully says the analysis is free. Whether that tagline reads as
 * a blanket claim in its own context is a judgement call for a person, not a
 * gap a regex can close — recorded here so it isn't rediscovered as a bug.
 *
 * A third gap, different in kind from the first two: not a match *shape* the
 * list got wrong, but a noun the list never had at all. `server`, `logs`,
 * `database`, and "data sent anywhere" were simply absent — `footer.description`
 * said "No server, no logs, just your data and your device" and `donation.body`
 * said "No login. No server. No data sent anywhere." in shipped copy, both
 * false at the same vendors (Cloudflare serves the site and keeps access logs,
 * Umami writes events to a database on our own server, AdSense receives ad requests),
 * and no pattern here could see either sentence because none of those words
 * were in the list to begin with.
 *
 * Name what that means plainly: **this list's coverage is historical, not
 * principled.** It was assembled from the specific incidents someone
 * remembered — an ad-free footer, a free-forever roadmap line — not derived
 * from an inventory of what the product actually runs. It will always be
 * blind to a vendor nobody has thought to name yet. The instruction that
 * follows from that, for whoever ships the next revenue surface or the next
 * data-leaving-the-browser integration: add the noun it falsifies to `BANNED`
 * below in the same change that ships it. Nothing else will prompt that later —
 * this file cannot invent a noun it has never been told about.
 *
 * Three things intentionally not in `BANNED`, each rejected on
 * stated grounds rather than left uncounted:
 *
 * - `login` is not a noun: "No login" is true everywhere it appears (this
 *   product genuinely requires none), and adding it would flag a true claim.
 * - `cloud` was tried and dropped. `NEGATION`/`GAP` cannot tell a claim about
 *   *this product* from a negation and a noun that land in the same sentence
 *   for an unrelated reason — a comparison page's "no login vs password
 *   required, local vs cloud" fired on `cloud` because the word described a
 *   *competitor*, not because this product claims to avoid it. That is not a
 *   bound-width problem like `roadmap.md`'s; no gap size fixes a match
 *   pointed at the wrong subject, so this noun was removed rather than kept
 *   as a known false positive.
 * - `upload` was tried and dropped. The product's own instructions are built
 *   on the bare verb — the route is `/upload`, the CTA says "Upload ZIP", the
 *   wizard's entire job is telling people to upload — so a negation anywhere
 *   nearby fires on instructional copy that asserts nothing:
 *   `"Not sure what to upload? See the guide"` matched because *Not* sits 60
 *   characters from *upload*, not because the sentence denies anything. The
 *   claim actually worth guarding — that this product does not receive what
 *   you upload — is already covered by `server` and `data sent anywhere`;
 *   keeping a noun that fires on instructional copy trains readers to ignore
 *   the file, which is a worse outcome than the coverage gap it would close.
 *
 * The last four entries (`servers`, `logs`, `databases`, `data sent
 * anywhere`) spent six weeks in a separate `LOCALE_ONLY_BANNED` list that ran
 * over `src/locales/en/*.json` only, deferred until
 * `fix/docs-deny-live-third-parties` had finished rewriting `docs/privacy.md`.
 * That branch merged as `ee6b92d` (#67) and the exemption outlived its own
 * stated condition — `docs/index.md` went on saying "No data collection, no
 * tracking, no servers" while the file that bans that sentence skipped the
 * corpus it was written for. Folded back 2026-09-03; the exemption is gone and
 * these run over `DOCS` like everything else.
 *
 * What the fold-back flagged, and what each one turned out to be, because the
 * two kinds are not the same defect:
 *
 * - **False claims, rewritten**: `docs/index.md`'s "No data collection, no
 *   tracking, no servers" and `docs/faq.md`'s "nothing is sent to any server
 *   or stored anywhere" — both blanket, both false since Umami and AdSense
 *   shipped, both narrowed to the claim that is actually true (the Instagram
 *   export is never uploaded).
 * - **A qualifier lost to a line break**: `docs/privacy.md` already said "no
 *   server that receives **your Instagram export**", correctly bounded — but
 *   `qualificationWindow` reads one line, and the noun phrase had wrapped onto
 *   the next one. Fixed by reflowing the source line, not by loosening the
 *   window: widening it would hand every pattern here a longer reach,
 *   including the ones that have been guarding `docs/*.md` all along. Hard
 *   wrapping is why this only bites markdown — a JSON locale string has no
 *   newline to hide the qualifier behind. That fix survives `prettier` only
 *   because `.prettierrc`'s `proseWrap` is left at its default of `preserve`;
 *   setting it to `always` would rewrap these files and could turn a correctly
 *   bounded sentence red. If that ever happens, the sentence is not the bug.
 */
// `none` joined this list 2026-09-08. README's comparison table said
// `| **Ads/Tracking** | ✅ None |` — false since AdSense shipped and Umami started
// logging — and every pattern below read straight past it, because a table cell
// carries no verb and none of the five words above appears in it. The gate was not
// wrong about the sentence; it never saw a sentence.
const NEGATION = '\\b(?:no|none|not|nothing|without|zero|never)\\b';
const GAP = '[^.\\n|]{0,60}';
const PHRASE_GAP = '[^.\\n|]{0,20}';

interface BannedEntry {
  readonly pattern: RegExp;
  readonly why: string;
  readonly qualifiedBy?: RegExp;
}

/**
 * Every entry without `qualifiedBy` treats a match as a violation, full
 * stop — that is correct for them, and stays correct. A handful of entries
 * need more than a match, because of what `docs/roadmap.md` exposed:
 * "Finding your unfollowers is free in full, forever. The only paid item is
 * a one-time $7 unlock…" is not a stale claim, it is the best sentence in
 * the docs on this subject — it states what's free, names the paid item, and
 * gives the price, in one breath. Rewording it to make a heuristic go quiet
 * would make the documentation worse to make the test greener. The FAQ's
 * `shareDataSafely` answer makes the same move a different way: "no servers
 * store or access your data" is true because the sentence has already said
 * *which* data — "your ZIP file". Compare both to `hero.json → trust.free`
 * ("Completely Free • Forever") and `footer.description` ("No server, no
 * logs, just your data and your device"): neither names a paid item, a
 * price, or a subject. Nothing distinguishes the safe strings from the false
 * ones by word count or character distance — that was never the real
 * distinction — only by whether the claim is **qualified**. That was the
 * rule this file's opening comment stated from the start ("if a future page
 * needs to say something precise… it can, and this test will not object")
 * — the patterns only started implementing it here, because this is where a
 * real qualified claim first collided with one of them.
 *
 * One rule, two ways to be qualified — `QUALIFIER_BOUND` is their union:
 *
 * - **Bounded by disclosure**: a price or a named paid item nearby
 *   (`QUALIFIER_DISCLOSURE` — this is what clears `roadmap.md`).
 * - **Bounded by subject**: the claim names *what* it's talking about — "your
 *   ZIP", "the export", "this file", "Instagram data" — rather than leaving
 *   it as an unscoped "your data" (`QUALIFIER_SUBJECT` — this is what clears
 *   `shareDataSafely`, and what `footer.description`'s "your data" fails,
 *   because "your data" is exactly the unscoped phrase that makes a claim
 *   blanket rather than the scoping that would make it safe).
 *
 * `qualifiedBy` marks an entry as needing this check; entries without it are
 * unaffected. A match is qualified when `qualifiedBy` matches inside
 * `qualificationWindow`: the rest of the match's own sentence plus the
 * sentence immediately following, never crossing a newline, and never
 * looking backward from the match. That newline rule does different jobs in
 * the two corpora this file reads: a `docs/*.md` list item is written as one
 * line, so stopping at `\n` keeps the window inside that bullet and out of
 * its neighbours; a `src/locales/en/*.json` string has no newlines in it at
 * all, so the rule just means "the rest of that string" — one JSON value is
 * already its own self-contained unit the way a whole Markdown file is not.
 *
 * State what this cannot do, because it is a proximity heuristic and nothing
 * more: it only looks forward from the match, so a subject named earlier in
 * the same paragraph — or a disclosure two paragraphs away — still reads as
 * unqualified and still fails. That is a deliberate, asymmetric bias, not an
 * oversight: over-flagging a claim that qualifies itself a little too far
 * away is a cheap false positive someone reads past in five seconds.
 * Under-flagging — letting a blanket claim through because *some* disclosure
 * exists somewhere on the page — is the failure this file exists to prevent;
 * that is what happened for three weeks before this file existed. When the
 * two costs conflict, this check is built to pay the cheap one.
 */
/**
 * Window used to check whether a match carrying `qualifiedBy` is scoped.
 * Bounded backward to the start of the match's own sentence or table cell
 * (last `.`, `?`, `!`, `\n`, or `|`) and forward to the end of its sentence
 * plus at most one following sentence, never crossing `\n` or `|`.
 */
function qualificationWindow(text: string, matchIndex: number): string {
  const before = text.slice(0, matchIndex);
  const sentenceStart =
    Math.max(...['.', '?', '!', '\n', '|'].map(mark => before.lastIndexOf(mark))) + 1;
  const after = text.slice(matchIndex);
  const cellEnd = after.search(/[\n|]/);
  const tail = cellEnd === -1 ? after : after.slice(0, cellEnd);
  const periodIndexes = [...tail.matchAll(/\./g)].map(match => match.index ?? -1);
  const cutoff = periodIndexes[1] === undefined ? tail.length : periodIndexes[1] + 1;
  return text.slice(sentenceStart, matchIndex) + tail.slice(0, cutoff);
}

const QUALIFIER_DISCLOSURE = /\$\d+|one[- ]time|paid (?:item|unlock|feature)/i;
const QUALIFIER_SUBJECT = /\b(?:your|the|this) (?:zip|export|file|instagram data|instagram export)\b/i;
const QUALIFIER_BOUND = new RegExp(`${QUALIFIER_DISCLOSURE.source}|${QUALIFIER_SUBJECT.source}`, 'i');

function isOffendingMatch(text: string, entry: BannedEntry): boolean {
  const flags = entry.pattern.flags.includes('g') ? entry.pattern.flags : `${entry.pattern.flags}g`;
  const globalPattern = new RegExp(entry.pattern.source, flags);
  for (const match of text.matchAll(globalPattern)) {
    if (!entry.qualifiedBy) return true;
    if (!entry.qualifiedBy.test(qualificationWindow(text, match.index ?? 0))) {
      return true;
    }
  }
  return false;
}

const BANNED: BannedEntry[] = [
  { pattern: new RegExp(`${NEGATION}${GAP}\\bpaywalls?\\b`, 'i'), why: 'a $7 export unlock is a paywall' },
  {
    pattern: new RegExp(`${NEGATION}${GAP}\\bpremium\\b${GAP}\\bfeatures?\\b`, 'i'),
    why: 'the export is a paid feature',
  },
  {
    pattern: new RegExp(`${NEGATION}${GAP}\\bads\\b`, 'i'),
    why: 'AdSense units ship on /upload and /results',
    qualifiedBy: /\bblocker\b/i,
  },
  {
    pattern: new RegExp(`${NEGATION}${GAP}\\bsponsored\\b${GAP}\\bcontent\\b`, 'i'),
    why: 'the AdSense units on /upload and /results are sponsored content',
  },
  {
    pattern: /\bnothing\b[^.\n|]{0,25}\bleaves?\b/i,
    why: 'the export never leaves the browser, but Umami events and ad requests do — name the subject',
  },
  { pattern: /remains completely free/i, why: 'the file export is paid' },
  {
    pattern: new RegExp(`\\bfree\\b${PHRASE_GAP}\\bforever\\b`, 'i'),
    why: 'true of the analysis, read as true of everything',
    qualifiedBy: QUALIFIER_BOUND,
  },
  // Gap-3 vocabulary — see the block comment above for why these four exist, why
  // `cloud` and `upload` don't, and why they ran over locales only until 2026-09-03.
  // All four take `qualifiedBy: QUALIFIER_BOUND` for the same reason `free forever`
  // does: a claim that names its subject — "no servers store or access **your ZIP
  // file**" — is a different claim from one that doesn't.
  {
    pattern: new RegExp(`${NEGATION}${GAP}\\bservers?\\b`, 'i'),
    why: 'Cloudflare serves the site end to end — there is a server',
    qualifiedBy: QUALIFIER_BOUND,
  },
  {
    pattern: new RegExp(`${NEGATION}${GAP}\\blogs?\\b`, 'i'),
    why: 'Cloudflare keeps access logs and Umami logs every event',
    qualifiedBy: new RegExp(
      `${QUALIFIER_BOUND.source}|\\b(?:read|access|inspect)\\s+those\\s+logs\\b`,
      'i',
    ),
  },
  {
    pattern: new RegExp(`${NEGATION}${GAP}\\bdatabases?\\b`, 'i'),
    why: "Umami's events land in a database on our own server",
    qualifiedBy: QUALIFIER_BOUND,
  },
  {
    pattern: new RegExp(`${NEGATION}${GAP}\\bdata\\b${PHRASE_GAP}\\bsent\\b${PHRASE_GAP}\\b(?:anywhere|to)\\b`, 'i'),
    why: 'Umami events and AdSense ad requests are data, and they are sent off-device',
    qualifiedBy: QUALIFIER_BOUND,
  },
  /**
   * The same denial, read the other way round — because a comparison table does not write
   * sentences.
   *
   * Every entry above reads NEGATION first and the noun second, which is the order prose
   * uses ("no ads"). A table splits the claim across two cells and reverses it: the subject
   * is the row label and the denial is the value. README shipped
   * `| **Ads/Tracking** | ✅ None | ⚠️ Usually present |` — false since AdSense shipped and
   * Umami started logging — and it survived BOTH the perimeter addition that brought README
   * into this file on 2026-09-08 AND the `none` widening of NEGATION made the same day.
   * Adding a word to the vocabulary could not help: the whole table *form* was invisible.
   *
   * Measured, not assumed: putting `✅ None` back with `none` already in NEGATION left all
   * 94 assertions green. That red-proof is why this entry exists.
   *
   * `[^\n]{0,60}` rather than `GAP` on purpose — `GAP` also stops at a period, and a table
   * row has none; one line is exactly the unit a row occupies.
   *
   * ⛔ The negation here is `none|nothing`, NOT the shared `NEGATION`, and that is
   * measured rather than cautious. Reversed with the full vocabulary this pattern flagged
   * three correct sentences and no false one: `tech-spec.md`’s "**Anonymous analytics**:
   * Umami (no personal data)", `roadmap.md`’s "**Umami Analytics** — Anonymous usage
   * statistics (no personal data, GDPR-compliant)" and `vs-followsback.md`’s "you want
   * tracking, not an answer". The first two are disclosures that name the vendor, which is
   * the opposite of this defect; the third is contrastive prose with no denial in it.
   * Rewording any of them would have made the documentation worse to make this file
   * greener — the move this file’s own comments forbid. A bare `none` or `nothing` has no
   * such use here: scanned across `docs/`, README and `src/locales/en`, reading every match
   * rather than the first, it matches nothing once the README cell is corrected.
   *
   * `qualifiedBy` for the same reason the four above carry it: `⚠️ Ads + analytics — never
   * usernames or your export file` names its subject and is a different claim from `✅ None`.
   */
  /**
   * Denying collection is arithmetic, not a privacy judgment.
   *
   * `src/lib/stats/events.ts` sends `account_count` from eight call sites and
   * `file_size_mb` from two — ten in total, both derived from the user's export. README
   * said "**No Data Collection** — we don't collect, send, or store any of your
   * information" and `docs/faq.md` said "100% local processing, no data collection", both
   * against those ten. Neither was reachable by any pattern here: the first says "send"
   * where the `data … sent … anywhere` entry wants "sent", and the second has no verb at
   * all.
   *
   * ⚠️ Scope, deliberately: this is the *collection* claim only. The neighbouring claims
   * about *locality* — "100% local", "never leaves your device" — are largely true, and
   * whether a derived count is "your data" is a privacy determination that belongs to
   * velum-cdpo, not to a regex. Those are filed, not gated.
   *
   * Blast radius measured before adding, reading every match across docs/, README and
   * src/locales/en: exactly the two sentences above, and nothing else.
   */
  {
    pattern: new RegExp(`${NEGATION}${GAP}\\bcollect(?:s|ed|ion|ing)?\\b`, 'i'),
    why: 'account_count leaves from eight call sites and file_size_mb from two — that is collection',
    qualifiedBy: new RegExp(
      `${QUALIFIER_BOUND.source}|\\b(?:personal (?:information|data)|information from children|data we do not collect)\\b`,
      'i',
    ),
  },
  {
    pattern: /\b(?:ads?|advertising|tracking|analytics)\b[^\n]{0,60}\b(?:none|nothing)\b/i,
    why: 'AdSense ships units on /upload and /results and Umami logs every page view — a cell denying either is false',
    qualifiedBy: QUALIFIER_BOUND,
  },
];

/**
 * The same failure one document over, found 2026-08-09.
 *
 * `42862d3` swept the docs for claims monetization had falsified and fixed every one
 * it found — but it was reading for *money*. These sentences went false at the same
 * instant, for the same reason, and it walked past them: `privacy.md` denied
 * advertising integrations and tracking cookies, `tech-spec.md` said "No cookies",
 * `roadmap.md` said "No data sharing with external services". All three were false
 * from the day AdSense shipped.
 *
 * They live in this file rather than a new one because they are not a second subject:
 * the class is "a claim that stopped being true without anyone editing the sentence",
 * and the surface that falsifies it is the same revenue surface as above.
 *
 * Same rule as the monetization list: a precise statement about a named third party is
 * allowed and this test will not object. What is banned is the sweeping form, which
 * goes false the moment any third party is added.
 */
const BANNED_PRIVACY = [
  { pattern: /no advertising/i, why: 'AdSense serves ads on /upload and /results' },
  { pattern: /no tracking cookies?/i, why: 'AdSense sets ad cookies once consent is given' },
  { pattern: /no data sharing/i, why: 'Umami receives events, AdSense receives ad requests' },
  { pattern: /no network requests? after/i, why: 'ad fills, /api/batch and the licence API all run after load' },
  {
    pattern: /\banonymous\b[^.\n]{0,20}\b(?:analytics|statistics)\b/i,
    why: 'Umami receives the size of the export and the pages in order (velum-cdpo, 2026-12-22)',
  },
  { pattern: /GDPR[- ]compliant/i, why: 'nobody has assessed it (velum-cdpo, 2026-12-22)' },
  {
    pattern: /\byour data never leaves\b/i,
    why: 'the export stays, but its account count and file size reach Umami (velum-cdpo, 2026-12-22)',
  },
];

/**
 * Two privacy policies on one origin drifted apart twice: PR #15 (AdSense) and PR #11
 * (Dodo, affiliates) both updated the React page at /privacy and left the docs copy
 * at /docs/privacy asserting the opposite — same domain, opposite claims, both indexed.
 *
 * The fix was to stop having two, so the ceiling below is the actual guard: a page that
 * points at the canonical policy cannot drift from it, and a page that restates the
 * policy will not fit. The old copy was 5,089 bytes. Raising this is allowed, but it has
 * to be a decision, not a side effect.
 *
 * Raised 3,500 → 3,800 on 2026-10-29, as that decision: the analytics move to our own
 * server added a recipient row (OVHcloud) and widened two others (Cloudflare, Umami),
 * taking the page to 3,571 bytes. The recipient table is the one thing this page must
 * keep complete; the ceiling still sits well under the 5,089-byte copy it exists to stop.
 */
const CANONICAL_PRIVACY_URL = /safeunfollow\.app\/privacy/;
const OWN_PRICE = `${formatPassPrice('month', 'en')} for 30 days or ${formatPassPrice('year', 'en')} for a year`;
const COMPARE_DOCS = DOCS.filter(doc => /^compare[\\/]/.test(doc.name));

const DOCS_PRIVACY_MAX_BYTES = 3800;

/**
 * The published docs escaped both of `product.md`'s standing bans: a performance figure
 * stated as measured, and a language count that drifts from `SUPPORTED_LANGUAGES`.
 *
 * Neither is hypothetical — `docs/faq.md` told readers the app was "tested and verified
 * with 1M+ accounts" and quoted "<5ms filtering" as an achieved result, while the only
 * 1M-scale test in the repo mocks IndexedDB entirely and asserts a 500ms ceiling; no
 * benchmark harness exists. Ten `docs/*.md` files independently said "11 languages" (some
 * naming Hindi, retired 2026-08-08) against the real, current count of ten. Both drifted
 * the same way this file's opening comment describes: true when written, false the moment
 * nobody updated the sentence.
 *
 * `PERFORMANCE_BANNED` is a literal-phrase list, not a `NEGATION`-style pattern — there is
 * no true way to say "tested and verified" or "<5ms" as an achieved result on this project,
 * so no `qualifiedBy` exemption exists for it the way `free forever` has one.
 *
 * No page is exempt. `docs/instagram-export.md` was, while it stayed frozen pending its
 * rewrite; the freeze ended and the page was rewritten in v1.7.0 (plan 2026-11-09-seo-aeo-geo,
 * task 06), so the exemption left in the same change, as this comment asked.
 */

const PERFORMANCE_BANNED: BannedEntry[] = [
  { pattern: /tested and verified/i, why: 'no benchmark harness exists; the 1M-scale test mocks IndexedDB' },
  { pattern: /<\s*5\s*ms/i, why: '<5ms is a design target, not a measurement (product.md → Performance Targets)' },
  { pattern: /sub-5ms/i, why: 'same target, same ban, the marketing-shorthand spelling' },
];

/**
 * A published figure and the caveat that makes it honest belong in one gate.
 *
 * `/docs/roadmap` and the README print the same two metrics, filter speed and search speed at
 * 1M accounts. `/docs/instagram-export` printed them too until 2026-12-22, when its table was
 * removed: a quoted table loses the caveat under it. `.claude/CLAUDE.md` -> "Performance Targets" forbids restating one as achieved, and
 * a table with a millisecond column and no caveat is exactly that restatement, in the form a
 * reader is most likely to quote back.
 *
 * The clause is READ from roadmap.md rather than written here, so the two pages cannot drift
 * apart the way the tech-spec's own wording already has. Only the sentence both pages can
 * truthfully make is compared: roadmap's paragraph ends with a link to what has been measured,
 * which the README does not have.
 *
 * Subjects are derived from two conditions, not listed: a page must name the metrics AND print
 * a millisecond figure. `faq.md` names them without a number ("stays interactive") and is
 * correctly out. `tech-spec.md` prints `sub-2ms` without naming them and carries its own,
 * differently-worded disclaimer at its section 5 — recorded, not unified here.
 */
const PERFORMANCE_CLAUSE_END = 'ceiling.';

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** The clause both pages must carry, derived from the page that already has it. */
function performanceClause(): string {
  const roadmap = DOCS.find(doc => doc.name === 'roadmap.md');
  expect(roadmap, 'roadmap.md is the source of this clause and was not found').toBeTruthy();
  const collapsed = collapse((roadmap as { text: string }).text);
  const start = collapsed.indexOf('Filter speed and search speed are design targets');
  expect(start, 'roadmap.md no longer carries the clause this rule is derived from').toBeGreaterThan(-1);
  const end = collapsed.indexOf(PERFORMANCE_CLAUSE_END, start);
  expect(end, 'the clause in roadmap.md no longer ends where this rule expects').toBeGreaterThan(-1);
  return collapsed.slice(start, end + PERFORMANCE_CLAUSE_END.length);
}

const NAMES_THE_METRICS = /filter speed|search speed/i;
const PRINTS_MILLISECONDS = /[<~]\s*\d+(\.\d+)?\s*ms\b|\b\d+(\.\d+)?\s*ms\b/i;

describe('a page that prints these two metrics says they are targets', () => {
  // README is a subject by the rule's own two conditions and was outside it only because it
  // was outside the corpus: on 2026-09-08 it printed the whole 10k/100k/1M target table with
  // no caveat at all, plus `5ms (1M accounts)` as an achieved comparison against paid apps.
  // It is the page a reader reaches first, and the one a Zenodo archive freezes.
  const subjects = [...DOCS, { name: 'README.md', text: README_TEXT }].filter(
    doc => NAMES_THE_METRICS.test(doc.text) && PRINTS_MILLISECONDS.test(doc.text),
  );

  it('finds the pages the rule is about', () => {
    // Guards the guard: an empty subject set would pass the loop below silently, which is how
    // a rule that no longer matches anything keeps reporting green.
    expect(subjects.map(doc => doc.name).sort()).toEqual([
      'README.md',
      'roadmap.md',
    ]);
  });

  for (const doc of subjects) {
    it(`${doc.name} carries the design-target clause`, () => {
      expect(
        collapse(doc.text),
        `${doc.name} prints a millisecond figure for filter or search speed with no caveat. ` +
          'Copy the clause from docs/roadmap.md; do not write a new one.',
      ).toContain(performanceClause());
    });
  }
});

/**
 * One capability claim, five documents, and the fifth was repaired into disagreeing with
 * the other four.
 *
 * README said `| **Account Limit** | ✅ Unlimited (1M+ tested) |` and the four
 * `docs/compare/*.md` pages said `| **Account size limit** | None — built and unit-tested
 * for 1,000,000 accounts |`. Both are false the same way: the limit is bounded by the
 * device's memory, and "tested" reads as end-to-end when the only 1M-scale test mocks
 * IndexedDB entirely. `None` is additionally invisible to every pattern in this file —
 * `account limit` is not one of the nouns the reversed-order entry above watches, so the
 * table form hid it there too.
 *
 * ⛔ The reason this gate exists rather than a fifth careful edit: fixing README alone
 * *created* the contradiction. One fact, five documents, two answers — arriving through a
 * repair instead of through drift, which is the direction `.claude/CLAUDE.md` -> "No copied
 * facts" does not warn about and is exactly as bad.
 *
 * So the claim is READ from README and required in every page that makes it, the way
 * `performanceClause()` reads its clause from `docs/roadmap.md`. Subjects are derived from
 * the row's presence, not listed, so a new comparison page joins the rule by writing the
 * row. `toContain` rather than equality because the compare pages carry the longer form
 * ("— unit-tested at 1,000,000 accounts") that a one-line README cell has no room for.
 */
const ACCOUNT_LIMIT_ROW = String.raw`^\|\s*\*\*Account (?:size )?limit\*\*\s*\|([^|]*)\|`;

function accountLimitCell(text: string): string | undefined {
  return new RegExp(ACCOUNT_LIMIT_ROW, 'im').exec(text)?.[1];
}

/**
 * The claim that replaced the blanket one is true — and held by nothing until this gate.
 *
 * `README.md` and `docs/faq.md` now say the analytics "never receive usernames or your
 * export file". Checked before it shipped, and it survived the check: `searchPerform` sends
 * `query_length`, never the query (`events.ts:187`); `usernameLabelResolution` sends a mode
 * enum, never a handle (`:621`); and a census of every payload property name in that file —
 * 47 of them — turned up no field carrying a value read from the archive. The
 * instrumentation transmits shape, not content, on purpose, and `:71-75` says so.
 *
 * ⛔ But it survives by today's absence, not by construction. `ErrorBoundary.tsx:43` calls
 * `analytics.errorBoundary(error.message, …)`, which forwards the message of ANY thrown
 * Error — including one thrown inside a third-party package — truncated to 200 characters.
 * That is an open free-text channel pointed straight at Umami. It carries nothing from the
 * archive today: the only four interpolated throws in `src/` interpolate a badge key, a
 * guide-step key, an HTTP status and a column name, and none of the six `throw new` sites
 * under `core/parsers`, `lib/errors`, `lib/indexeddb` or `lib/export` interpolates at all
 * (verified with a control, because an empty grep is not a measurement). One
 * `throw new Error(\`bad username: ${name}\`)` falsifies the sentence, in a file nobody
 * would think to read alongside the README — and by then the README is inside a Zenodo
 * archive that cannot be rewritten.
 *
 * So the channel is pinned rather than the sentence. This repository's convention is that a
 * free-text analytics field is truncated at the call site with `.slice(0, N)`; the three
 * below are every such field (`file_hash_prefix` was removed in T5 / v1.8 task 09). Adding
 * a fourth goes red on purpose: the question it forces is "does the README still tell the
 * truth", and that question has to be asked while the field is being added.
 */
describe('the analytics payload carries shape, not content', () => {
  const EVENTS = readFileSync(join(process.cwd(), 'src/lib/stats/events.ts'), 'utf-8');
  const truncatedFields = (): string[] => [
    ...new Set(
      [...EVENTS.matchAll(/^\s*([a-z_]+): [A-Za-z][A-Za-z0-9]*\??\.slice\(/gm)].map(m => m[1]),
    ),
  ].sort();

  it('finds the truncations the rule is about', () => {
    // Guards the guard: a changed call-site style would yield an empty set, and the
    // assertion below would then be comparing nothing to nothing.
    expect(truncatedFields().length).toBeGreaterThan(0);
  });

  it('no analytics field carries free text beyond the three on record', () => {
    expect(
      truncatedFields(),
      'a new truncated analytics field appeared. Free text can carry a username. Check it ' +
        'against the README claim "never receive usernames or your export file" before ' +
        'adding it here — that sentence is going into a Zenodo archive that cannot be edited.',
    ).toEqual(['component_stack', 'error_message', 'message']);
  });
});

describe('every page that states an account limit states the same one', () => {
  /** The claim itself, derived from README — never a second copy typed here. */
  const claim = (): string => {
    const cell = accountLimitCell(README_TEXT);
    expect(cell, 'README no longer carries an account-limit row to derive the claim from').toBeTruthy();
    // Strip the status emoji README uses in that column; keep the words.
    return String(cell).replace(/[^\u0020-\u007E]/g, '').trim();
  };

  const subjects = DOCS.filter(doc => accountLimitCell(doc.text) !== undefined);

  it('finds the pages the rule is about', () => {
    // Guards the guard: an empty subject set would pass the loop below in silence.
    expect(subjects.map(doc => doc.name).sort()).toEqual([
      'compare/index.md',
      'compare/vs-followers-app.md',
      'compare/vs-followsback.md',
      'compare/vs-unfollowgram.md',
    ]);
  });

  it('derives a claim from README rather than an empty string', () => {
    expect(claim().length).toBeGreaterThan(5);
  });

  for (const doc of subjects) {
    it(`${doc.name} states the account limit the way README states it`, () => {
      expect(
        String(accountLimitCell(doc.text)),
        `${doc.name} disagrees with README about the account limit. Copy README's wording; ` +
          'do not write a new one. "None" is false — device memory bounds it.',
      ).toContain(claim());
    });
  }
});

/**
 * The same regexes, aimed at shipped product UI instead of docs.
 *
 * `docs/*.md` is the page a sceptical reader checks; `src/locales/en/*.json` is what
 * the product actually says while they are using it, and it drifted the same way:
 * `faq.json` → `items.free.answer` told users the tool "includes no subscriptions,
 * paywalls, or hidden limits" in production, past the same 2026-07-27 monetization
 * date the comment above is about, and this file never looked at it.
 *
 * English only, and every namespace in it, not just `faq`. English is where these
 * claims are first written — the other nine locales are translations of it, and a
 * regex tuned on English words reads as false coverage on Russian, Japanese or
 * Arabic sentences it cannot actually parse. Applying it there would look like a
 * check and would not be one. That is not a guess any more: the per-language table
 * GH#82 asked for was built and measured on 2026-09-15, and with a control that
 * fired in all ten languages it returned 19 matches, every one of them false —
 * workings in `src/__tests__/locales/claim-key-source-freshness.test.ts`.
 *
 * What those locales get instead is narrower and does not need to read the
 * language, and it is now two things rather than one: `ARCHIVED_FALSE_FAQ_FREE_ANSWER`
 * below, which stops one retired claim from returning anywhere, and that same file,
 * which goes red when the English sentence a translation was made from changes at
 * all. Neither reads a word of the nine languages.
 */
function jsonStringValues(value: unknown, keyPath: string[] = []): Array<{ keyPath: string; text: string }> {
  if (typeof value === 'string') {
    return [{ keyPath: keyPath.join('.'), text: value }];
  }
  if (value !== null && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
      jsonStringValues(child, [...keyPath, key]),
    );
  }
  return [];
}

const LOCALES_ROOT = join(process.cwd(), 'src', 'locales');

function localeDirs(): string[] {
  return readdirSync(LOCALES_ROOT).filter(entry => statSync(join(LOCALES_ROOT, entry)).isDirectory());
}

const EN_LOCALE_DIR = join(LOCALES_ROOT, 'en');
const EN_LOCALE_FILES = readdirSync(EN_LOCALE_DIR)
  .filter(entry => entry.endsWith('.json'))
  .map(entry => {
    const data: unknown = JSON.parse(readFileSync(join(EN_LOCALE_DIR, entry), 'utf-8'));
    return { name: entry, values: jsonStringValues(data) };
  });

function getPath(value: unknown, path: readonly string[]): unknown {
  return path.reduce<unknown>((acc, key) => {
    if (acc !== null && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, value);
}

/**
 * "Works offline" — a claim nothing in the build ever made true (GH#224).
 *
 * `vite/pwa-config.ts` precaches `**\/*.{ico,png,svg}` and nothing else: 15 icons on
 * production, no HTML, no JS. Navigations are `NetworkFirst` with a 3 s timeout and
 * chunks are `StaleWhileRevalidate` — cached only after they have been fetched once. So
 * what actually works with the network off is a page you have already opened, after
 * an analysis you have already run. `docs/roadmap.md` said "176 precached assets" (the
 * number was 15, and they were icons), eight hero locales said "Works offline.", the
 * `SoftwareApplication` `featureList` said it in JSON-LD, and README said the app shell
 * was "precached at build time". Ruled 2026-09-08 (lumen-cro, operator-approved):
 * retire the claim from the hero, the schema and the meta descriptions; keep one narrowed
 * sentence where a reader asks the question.
 *
 * The narrowed form is allowed by the same rule as `free forever`: it is qualified. Here
 * the qualifier is the word that names what has to have happened first — `already`
 * ("pages you have already opened keep working with the network off"). A sentence that
 * says "offline" without it is the blanket claim.
 *
 * A line ending in `?` is a question, not a claim, and is skipped — the FAQ heading that
 * introduces the narrowed answer would otherwise fail on its own title.
 *
 * `docs/privacy.md` was exempted here for one day, because its line sat inside PR #234
 * while that PR was open. The exemption came out in the change that narrowed the line
 * (2026-09-08, velum-cdpo) — an exemption is a debt with a named creditor, not a setting.
 *
 * Non-English locales are not read by this regex, per this file's own rule above; the
 * eight hero sentences that were deleted are archived below instead, and their return is
 * caught by bytes.
 */
const OFFLINE_CLAIM = /\b(?:offline|without (?:an? )?internet(?: connection)?|network off)\b/i;
const OFFLINE_QUALIFIER = /\balready\b/i;

const OFFLINE_KNOWN_VIOLATIONS = [
  '100% Private. Works offline.',
  'Install as app, works fully offline',
  '- **Offline**: Works without internet connection',
  '| **Offline Mode**    | ✅ Works offline | ❌ Requires internet |',
  'Full offline functionality after first load',
  'the app works completely offline. You can even save the page for offline use.',
];

const OFFLINE_KNOWN_INNOCENTS = [
  'Pages you have already opened keep working with the network off',
  'Can I use it offline?',
  '**Q: Can I use it offline?**  ',
  'a route keeps working with the network off only after it has already been opened',
];

/**
 * The sentence around a match, bounded by `.`, `?`, `!` or a line break on either side.
 *
 * Deliberately NOT `qualificationWindow`: that one looks forward only, which is right
 * for "no servers … store your ZIP" and wrong here, because the qualifier that makes an
 * offline sentence true names what happened *first* and therefore comes first —
 * "pages you have **already** opened keep working with the network off". A forward-only
 * window read that sentence as unqualified on the first run of this gate.
 */
function sentenceOf(text: string, index: number): { sentence: string; terminator: string } {
  const before = text.slice(0, index);
  const start = Math.max(...['.', '?', '!', '\n'].map(mark => before.lastIndexOf(mark))) + 1;
  const rest = text.slice(index);
  const end = rest.search(/[.?!\n]/);
  const sentence = text.slice(start, end === -1 ? text.length : index + end);
  const terminator = end === -1 ? '' : rest[end];
  return { sentence, terminator };
}

function offlineOffences(text: string): string[] {
  return [...text.matchAll(new RegExp(OFFLINE_CLAIM.source, 'gi'))]
    .map(match => sentenceOf(text, match.index ?? 0))
    .filter(({ sentence, terminator }) => terminator !== '?' && !OFFLINE_QUALIFIER.test(sentence))
    .map(({ sentence }) => sentence.trim());
}

/** The literal sentence each hero locale carried until 2026-09-08. `ar` and `id` never did. */
const ARCHIVED_FALSE_HERO_OFFLINE: Readonly<Record<string, string>> = {
  de: 'Funktioniert offline.',
  en: 'Works offline.',
  es: 'Funciona offline.',
  fr: 'Fonctionne hors ligne.',
  ja: 'オフラインでも使えます。',
  pt: 'Funciona offline.',
  ru: 'Работает офлайн.',
  tr: 'Çevrimdışı çalışır.',
};

describe('no page or bundle says the app works offline without saying what has to have happened first', () => {
  it('the detector goes red on the sentences that were live', () => {
    expect(OFFLINE_KNOWN_VIOLATIONS.filter(text => offlineOffences(text).length === 0)).toEqual([]);
  });

  it('the detector stays quiet on the narrowed form and on a question', () => {
    expect(OFFLINE_KNOWN_INNOCENTS.filter(text => offlineOffences(text).length > 0)).toEqual([]);
  });

  const subjects = [
    ...DOCS,
    { name: 'README.md', text: README_TEXT },
    { name: 'src/components/PrivacyPolicy.tsx', text: PRIVACY_POLICY_TEXT },
    ...(LLMS_TXT_EXISTS ? [{ name: 'public/llms.txt', text: LLMS_TXT_TEXT }] : []),
    ...EN_LOCALE_FILES.map(file => ({
      name: `src/locales/en/${file.name}`,
      text: file.values.map(value => value.text).join('\n'),
    })),
  ];

  for (const doc of subjects) {
    it(`${doc.name} makes no unqualified offline claim`, () => {
      expect(
        offlineOffences(doc.text),
        `${doc.name}: the precache is icons only (vite/pwa-config.ts); say what has already ` +
          'happened for it to work — "pages you have already opened" — or drop the claim',
      ).toEqual([]);
    });
  }

  it('the archived hero sentences name only locales that exist', () => {
    const dirs = new Set(localeDirs());
    expect(Object.keys(ARCHIVED_FALSE_HERO_OFFLINE).filter(lang => !dirs.has(lang))).toEqual([]);
  });

  for (const lang of localeDirs()) {
    it(`${lang}/hero.json does not carry its archived offline sentence back`, () => {
      const hero: unknown = JSON.parse(readFileSync(join(LOCALES_ROOT, lang, 'hero.json'), 'utf-8'));
      const strings = jsonStringValues(hero).map(value => value.text);
      const archived = ARCHIVED_FALSE_HERO_OFFLINE[lang];
      if (archived) {
        expect(strings.filter(text => text.includes(archived))).toEqual([]);
      }
      // Language-neutral: the loanword is spelled the same in de/es/pt/id, and a new claim in
      // a locale that never had one is the case the archive cannot see.
      expect(strings.filter(text => /\boffline\b/i.test(text))).toEqual([]);
    });
  }
});

/**
 * A sentence that says where the ads are names every screen that carries one of ours.
 *
 * Until PR #284 our units sat on `/results` only, and five public sentences said so —
 * `is-it-safe.md`, the FAQ JSON-LD in `faq-schema/is-it-safe.json`, two comparison pages and
 * the AdSense row of `privacy.md`. PR #284 put a unit on `/upload`, the screen where the export
 * is read, and nothing here could see that any of the five had just gone false: they are
 * true-when-written inventories, the exact class this file's opening comment describes.
 *
 * So the subject is derived, not listed: any line or sentence that names advertising AND a
 * screen. Such a sentence must mention the upload screen exactly when `UploadZone.tsx`
 * renders `<UploadAdSlot>` — so the rule also goes red the other way, if the unit is removed
 * and the copy is not.
 *
 * ⚠️ Limit, stated: the unit is a line or a sentence, so a claim hard-wrapped across two lines
 * of markdown splits into halves that each look innocent. Same limit as `qualificationWindow`.
 */
const AD_TERM = /\b(?:ads|ad requests?|ad units?|advertising|adsense)\b/i;
const SCREEN_TERM = /\b(?:results|upload) (?:page|screen)s?\b|\/(?:results|upload)\b/i;
const NAMES_UPLOAD = /\bupload\b/i;

const AD_LOCATION_KNOWN_VIOLATIONS = [
  'what *does* leave your browser is anonymous page-view counting, and ad requests on the results screen.',
  'The site itself does load anonymous page analytics, and the results page carries ads.',
  "| Google AdSense | ad requests and advertising cookies, subject to your consent choice | the units we place are on `/results`; Google's own automatic placements can appear on any screen once its script has started |",
];

function adLocationUnits(text: string): string[] {
  return text
    .split(/\n|(?<=[.?!])\s+/)
    .filter(unit => AD_TERM.test(unit) && SCREEN_TERM.test(unit));
}

describe('a sentence that locates the ads names the upload screen exactly when it carries one', () => {
  const uploadUnitShips = /<UploadAdSlot\b/.test(
    readFileSync(join(process.cwd(), 'src', 'components', 'UploadZone.tsx'), 'utf-8'),
  );
  const offences = (text: string): string[] =>
    adLocationUnits(text).filter(unit => NAMES_UPLOAD.test(unit) !== uploadUnitShips);

  it('the detector finds the sentences that went false with PR #284', () => {
    // Control: while the upload unit ships, every archived sentence is an offence. If this
    // goes red, either the detector stopped seeing them or the unit was removed — read which.
    expect(uploadUnitShips, 'UploadZone.tsx no longer renders <UploadAdSlot>').toBe(true);
    expect(AD_LOCATION_KNOWN_VIOLATIONS.filter(text => offences(text).length === 0)).toEqual([]);
  });

  const FAQ_SCHEMA = join(DOCS_ROOT, 'faq-schema', 'is-it-safe.json');
  const subjects = [
    ...DOCS,
    { name: 'README.md', text: README_TEXT },
    { name: 'src/components/PrivacyPolicy.tsx', text: PRIVACY_POLICY_TEXT },
    { name: 'faq-schema/is-it-safe.json', text: readFileSync(FAQ_SCHEMA, 'utf-8') },
    ...(LLMS_TXT_EXISTS ? [{ name: 'public/llms.txt', text: LLMS_TXT_TEXT }] : []),
    ...EN_LOCALE_FILES.map(file => ({
      name: `src/locales/en/${file.name}`,
      text: file.values.map(value => value.text).join('\n'),
    })),
  ];

  it('finds sentences to check', () => {
    // Guards the guard: a subject set with no ad-location sentence in it passes in silence.
    expect(subjects.flatMap(doc => adLocationUnits(doc.text)).length).toBeGreaterThan(3);
  });

  for (const doc of subjects) {
    it(`${doc.name} locates the ads on every screen that carries one of ours`, () => {
      expect(
        offences(doc.text),
        `${doc.name}: our units are on ${uploadUnitShips ? '/upload and ' : ''}/results ` +
          '(UploadZone.tsx, AccountListSection.tsx) — a sentence saying where ads are must say so',
      ).toEqual([]);
    });
  }
});

/**
 * Claim-bearing keys, watched in every locale by a different method than the
 * regexes above: this is an exact-string archive, not a pattern match, because
 * a pattern match is exactly what stops working outside English.
 *
 * Each value below is the real `items.free.answer` string every one of the 10
 * locales — English included — held on 2026-08-17, captured immediately before
 * this claim was rewritten. Freezing it here means a translated copy of the
 * removed claim cannot quietly reappear the next time someone touches a locale
 * file without anyone noticing, even in a language nobody on this check can read.
 *
 * What this guard is blind to, stated plainly rather than left implicit: it
 * cannot catch a *new* false claim invented directly in a non-English locale — it
 * only catches the return of a string that was caught once before, in English,
 * and archived here. It does not understand Arabic, Japanese, or any of the
 * other eight languages it is guarding; it only compares bytes. Start this list
 * small (`faq.items.free.answer`) and extend it if another key earns the same
 * treatment — do not expand the regex approach to non-English text instead.
 */
const ARCHIVED_FALSE_FAQ_FREE_ANSWER: Readonly<Record<string, string>> = {
  ar: 'نعم. هذه الأداة مجانية 100%، مفتوحة المصدر (رخصة MIT)، وبدون اشتراكات أو حواجز دفع أو قيود مخفية. معظم البدائل تتقاضى $5-10/شهر. يستخدم هذا المتتبع تصدير بيانات انستغرام الرسمي المعالج محلياً، مما يلغي تكاليف الخادم تماماً. اعرض كودنا على GitHub.',
  de: 'Ja. Dieses Tool ist 100% kostenlos, Open-Source (MIT-Lizenz), und enthält keine Abonnements, Paywalls oder versteckten Limits. Die meisten Alternativen verlangen 5-10€/Monat. Dieser Tracker verwendet deinen offiziellen Instagram-Datenexport, der lokal verarbeitet wird, und eliminiert Serverkosten vollständig.',
  en: 'Yes. This tool is 100% free, open-source (MIT license), and includes no subscriptions, paywalls, or hidden limits. Most alternatives charge $5-10/month. This tracker uses your official Instagram data export processed locally, eliminating server costs entirely. View our code on GitHub.',
  es: 'Sí. Esta herramienta es 100% gratuita, de código abierto (licencia MIT), y no incluye suscripciones, muros de pago ni límites ocultos. La mayoría de alternativas cobran $5-10/mes. Este rastreador usa tu exportación oficial de datos de Instagram procesada localmente, eliminando costos de servidor por completo.',
  fr: "Oui. Cet outil est 100% gratuit, open source (licence MIT), et n'inclut aucun abonnement, mur payant ou limite cachée. La plupart des alternatives facturent 5-10$/mois. Ce suivi utilise votre exportation officielle de données Instagram traitée localement, éliminant entièrement les coûts serveur.",
  id: 'Ya. Alat ini 100% gratis, open-source (lisensi MIT), dan tidak termasuk langganan, paywall, atau batasan tersembunyi. Kebanyakan alternatif mengenakan biaya Rp75.000-150.000/bulan. Pelacak ini menggunakan ekspor data Instagram resmi Anda yang diproses secara lokal, menghilangkan biaya server sepenuhnya.',
  ja: 'はい。このツールは100%無料、オープンソース（MITライセンス）で、サブスクリプション、有料機能、隠れた制限はありません。ほとんどの代替品は月額500-1000円かかります。このトラッカーは公式Instagramデータエクスポートをローカルで処理し、サーバーコストを完全に排除しています。',
  pt: 'Sim. Esta ferramenta é 100% gratuita, código aberto (licença MIT), e não inclui assinaturas, paywalls ou limites ocultos. A maioria das alternativas cobra R$25-50/mês. Este rastreador usa sua exportação oficial de dados do Instagram processada localmente, eliminando custos de servidor completamente.',
  ru: 'Да. Этот инструмент на 100% бесплатный, с открытым исходным кодом (лицензия MIT), без подписок, платных функций и скрытых ограничений. Большинство альтернатив берут $5-10/месяц. Этот трекер использует ваш официальный экспорт данных Instagram, обрабатываемый локально, полностью исключая серверные расходы.',
  tr: 'Evet. Bu araç %100 ücretsiz, açık kaynaklı (MIT lisansı) ve abonelik, ödeme duvarı veya gizli limit içermez. Çoğu alternatif aylık 5-10$ alır. Bu izleyici, yerel olarak işlenen resmi Instagram veri dışa aktarımınızı kullanarak sunucu maliyetlerini tamamen ortadan kaldırır.',
};

describe('docs monetization claims', () => {
  it('finds documentation to check', () => {
    expect(DOCS.length).toBeGreaterThan(5);
  });

  for (const entry of BANNED) {
    it(`never claims ${String(entry.pattern)} — ${entry.why}`, () => {
      const offenders = DOCS.filter(doc => isOffendingMatch(doc.text, entry)).map(doc => doc.name);

      expect(offenders, `${offenders.join(', ')} — ${entry.why}`).toEqual([]);
    });
  }

  it('should not flag a claim that names its subject', () => {
    // The gate above bans the blanket subject, not the verb. If this control ever goes red the
    // pattern has widened onto the correct wording, which ships in four places.
    expect('Your Instagram export never leaves this browser.').not.toMatch(
      /\bnothing\b[^.\n]{0,25}\bleaves?\b/i
    );
  });

  for (const { pattern, why } of BANNED_PRIVACY) {
    it(`never claims ${String(pattern)} — ${why}`, () => {
      const offenders = DOCS.filter(doc => pattern.test(doc.text)).map(doc => doc.name);

      expect(offenders, `${offenders.join(', ')} — ${why}`).toEqual([]);
    });
  }

  /**
   * `docs/is-it-safe.md` tells the reader "We do not publish a browser extension."
   * That sentence is the third of three velum-cdpo approved on 2026-09-03
   * (`decisions/2026-09-03-velum-cdpo-we-license-the-checklist-and-refuse-the-named-claim.md`),
   * deliberately split off from the two permanent ones because it is the
   * reversible one: shipping an extension later falsifies this clause alone. The
   * ruling asks for it to be gated structurally rather than merely written, which
   * is what this is — the day a `manifest_version` artifact lands, this test goes
   * red and whoever added it has to edit the sentence in the same change.
   *
   * The inventory comes from `git ls-files`, not a directory walk, because "in
   * the repo" is what the claim is about and a walk finds vendored copies that
   * are not ours — `.ds-sync/node_modules` alone carries a `manifest.webmanifest`
   * belonging to playwright. The length assertion is not decoration: an empty
   * list from a failed `git` call would otherwise pass this test silently, which
   * is the failure mode the rest of this file exists to prevent.
   */
  it('publishes no browser extension, which is what lets the docs say so', () => {
    const tracked = execSync('git ls-files -z', { cwd: process.cwd(), encoding: 'utf-8' })
      .split('\0')
      .filter(Boolean);

    expect(tracked.length, 'git ls-files returned nothing — the gate could not run').toBeGreaterThan(100);

    const manifests = tracked.filter(file => {
      const name = basename(file);
      return /^manifest.*\.json$/i.test(name) || name.endsWith('.webmanifest');
    });

    const extensionManifests = manifests.filter(file =>
      /"manifest_version"/.test(readFileSync(join(process.cwd(), file), 'utf-8')),
    );

    expect(
      extensionManifests,
      'an extension manifest ships in this repo — docs/is-it-safe.md says we publish none',
    ).toEqual([]);
  });

  it('keeps exactly one privacy policy, and it is not this one', () => {
    const doc = DOCS.find(entry => entry.name === 'privacy.md');

    expect(doc, 'docs/privacy.md exists').toBeDefined();
    expect(doc!.text, 'points at the canonical policy').toMatch(CANONICAL_PRIVACY_URL);
    expect(
      Buffer.byteLength(doc!.text, 'utf-8'),
      'short enough that it cannot be a second policy'
    ).toBeLessThan(DOCS_PRIVACY_MAX_BYTES);
  });

  // The comparison pages are the ones that put a number in a Price row next to a
  // competitor's monthly fee. A reader comparing prices there must be able to
  // see ours, not discover it at a checkout.
  //
  // From 2026-09-01 to 2026-12-22 our own numeral was banned here, because the export price
  // depended on the country. Since v1.8.0 there is one list price, so the pages state it, and
  // the amounts are read from `pro-plans.ts`: a price change turns every stale page red.
  //
  // The subject set was `/\|\s*\*\*Price\*\*\s*\|/` until 2026-09-03 and broke on task 04, which
  // split that row into "Free" and "Paid" on three pages. A row label is a proxy for "this page
  // presents our offer", and a proxy fails on a copy reshape while the claim it guards is still
  // there — the same shape as the stale fact above, one level milder. The directory is the real
  // subject: every page under `docs/compare/` sells the comparison, so every one of them owes the
  // reader our terms. Derived, so a new page is covered the day it lands.
  it('states both Pro prices on every comparison page', () => {
    expect(COMPARE_DOCS.length, 'comparison pages found').toBeGreaterThan(1);
    for (const doc of COMPARE_DOCS) {
      expect(doc.text, `${doc.name} discloses the export is a one-time purchase`).toMatch(/one-time/i);
      expect(doc.text, `${doc.name} states the current Pro prices`).toContain(OWN_PRICE);
    }
  });

  it('states no other Pro price anywhere in the docs or llms.txt', () => {
    const stated = [...DOCS, { name: 'llms.txt', text: LLMS_TXT_TEXT }].flatMap(doc =>
      [...doc.text.matchAll(/\$[\d.]+ for 30 days(?: or \$[\d.]+ for a year)?/g)].map(m => ({
        name: doc.name,
        price: m[0],
      })),
    );
    expect(stated.length).toBeGreaterThan(COMPARE_DOCS.length);
    expect(stated.filter(({ price }) => price !== OWN_PRICE)).toEqual([]);
  });

  it('never states a language count other than SUPPORTED_LANGUAGES.length', () => {
    // public/llms.txt lives outside docs/ but makes the same claim ("Available in 10
    // languages") and is at least as likely to go stale silently — included as a subject
    // here rather than duplicating this check for one more file.
    const subjects = [
      ...DOCS,
      { name: 'public/llms.txt', text: LLMS_TXT_TEXT },
      { name: 'README.md', text: README_TEXT },
    ];
    const pattern = /\b(\d+)\s+languages?\b/gi;
    const offenders = subjects.flatMap(doc => {
      const badCounts = [...doc.text.matchAll(pattern)]
        .map(match => Number(match[1]))
        .filter(count => count !== SUPPORTED_LANGUAGES.length);
      return badCounts.length > 0 ? [`${doc.name} (${[...new Set(badCounts)].join(', ')})`] : [];
    });

    expect(
      offenders,
      `${offenders.join(', ')} — the real count is ${SUPPORTED_LANGUAGES.length} (src/config/languages.ts)`,
    ).toEqual([]);
  });

  for (const entry of PERFORMANCE_BANNED) {
    it(`never claims ${String(entry.pattern)} in docs/*.md — ${entry.why}`, () => {
      const offenders = DOCS.filter(
        doc => entry.pattern.test(doc.text),
      ).map(doc => doc.name);

      expect(offenders, `${offenders.join(', ')} — ${entry.why}`).toEqual([]);
    });
  }
});

describe('README monetization claims', () => {
  it('finds a README to check', () => {
    expect(README_TEXT.length).toBeGreaterThan(1000);
  });

  for (const entry of BANNED) {
    it(`never claims ${String(entry.pattern)} in README.md — ${entry.why}`, () => {
      expect(isOffendingMatch(README_TEXT, entry), entry.why).toBe(false);
    });
  }
});

describe('shipped UI copy monetization claims — English locale', () => {
  it('finds English locale files to check', () => {
    expect(EN_LOCALE_FILES.length).toBeGreaterThan(0);
  });

  for (const entry of BANNED) {
    it(`never claims ${String(entry.pattern)} in src/locales/en — ${entry.why}`, () => {
      const offenders = EN_LOCALE_FILES.flatMap(file =>
        file.values
          .filter(({ text }) => isOffendingMatch(text, entry))
          .map(({ keyPath }) => `${file.name}:${keyPath}`),
      );

      expect(offenders, `${offenders.join(', ')} — ${entry.why}`).toEqual([]);
    });
  }
});

describe('shipped UI copy monetization claims — archived-claim regression guard, all locales', () => {
  it('has an archived string for every locale on disk', () => {
    // Not a copied count (see CLAUDE.md "No copied facts") — derived from the
    // directories that actually exist, so a new locale fails loudly here
    // instead of silently skipping the checks below.
    expect(Object.keys(ARCHIVED_FALSE_FAQ_FREE_ANSWER).sort()).toEqual(localeDirs().sort());
  });

  for (const locale of Object.keys(ARCHIVED_FALSE_FAQ_FREE_ANSWER)) {
    it(`${locale}/faq.json items.free.answer exists and is not the archived false claim`, () => {
      const data: unknown = JSON.parse(readFileSync(join(LOCALES_ROOT, locale, 'faq.json'), 'utf-8'));
      const answer = getPath(data, ['items', 'free', 'answer']);

      expect(answer, `${locale}/faq.json items.free.answer is missing`).toBeTypeOf('string');
      expect(answer, `${locale}/faq.json items.free.answer regressed to the archived claim`).not.toBe(
        ARCHIVED_FALSE_FAQ_FREE_ANSWER[locale],
      );
    });
  }
});

/**
 * Comparison pages carry facts about other companies, and those facts expire
 * without notice — the day a rival edits a pricing page, ours is wrong and
 * nothing tells us. velum-cdpo's 2026-09-03 ruling made two rules binding on
 * this directory; both are structural here rather than remembered:
 *
 * 1. A price on the page requires a check date on the page. Without the date a
 *    reader cannot tell a figure read last week from one read last year.
 * 2. No HTML comments. A withheld claim about a named competitor left in a
 *    comment is still served to the client and still findable in view-source,
 *    which is worse than either publishing it or never writing it. The rule is
 *    blanket rather than content-aware on purpose: a gate that tried to judge
 *    which comments are safe would be the recollection this replaces.
 *
 * The subject list is derived from the directory, not enumerated — the class of
 * defect in `progress.md` P1 row 14, where a hand-listed gate passed green while
 * an un-enumerated subject shipped broken.
 */
// `[^\n]`, not `[^.\n]`: the sentence that carries the date usually names the domain it was
// checked on, and a domain contains a period. The stricter class silently failed to match
// "checked on followsback.com's own pages on 2026-09-02" — found by proving this red.
const CHECK_DATE = /checked[^\n]{0,60}?\b\d{4}-\d{2}-\d{2}\b/i;
const CURRENCY_AMOUNT = /[$€£]\s?\d/;

describe('comparison pages state facts about others with an expiry', () => {
  it('finds the comparison pages', () => {
    expect(COMPARE_DOCS.length).toBeGreaterThan(1);
  });

  for (const doc of COMPARE_DOCS) {
    it(`${doc.name} dates any price it states`, () => {
      // The body, not the frontmatter: a date visible only in the `description`
      // meta tag dates the search snippet and not the table the reader is
      // reading. Found the first time this gate was proved red — it passed on a
      // page whose visible copy carried no date at all.
      // Our own price is read from the code, so only a rival's amount needs a date.
      const body = doc.text.replace(/^---\n[\s\S]*?\n---\n/, '').split(OWN_PRICE).join('');
      if (!CURRENCY_AMOUNT.test(body)) return;

      expect(
        CHECK_DATE.test(body),
        `${doc.name} names a price but carries no "checked … YYYY-MM-DD" line in its body`,
      ).toBe(true);
    });

    it(`${doc.name} holds no HTML comment`, () => {
      expect(doc.text, `${doc.name} carries an HTML comment, which is served to the client`).not.toMatch(/<!--/);
    });
  }
});

/**
 * `/llms.txt` is a summary of the product written for a machine, which makes it the one
 * published surface most likely to be quoted whole and least likely to be re-read by a human.
 * It gets the same claim discipline as the docs corpus, from the same lists — not a copy of
 * them, the lists themselves.
 *
 * Stricter than the docs rule in one way, deliberately: the `qualifiedBy` exemptions that let a
 * docs page say "free" next to its qualifier are not honoured here. A bullet list has no room
 * for a qualifier, so the unqualified claim simply may not appear.
 */

/**
 * Extracted predicates, not inlined into the `it`s below, for one reason: a control test
 * that duplicates an assertion's logic instead of calling it proves nothing about the
 * assertion — it proves the copy works. Both the real checks and their controls below call
 * these same functions, so a control failing means the real check would have failed too.
 */
const LLMS_TXT_MIN_BYTES = 200;
const LLMS_TXT_MAX_BYTES = 4096;

function withinSizeBudget(byteLength: number): boolean {
  return byteLength > LLMS_TXT_MIN_BYTES && byteLength < LLMS_TXT_MAX_BYTES;
}

function extractDocsLinks(text: string): string[] {
  return [...text.matchAll(/https:\/\/safeunfollow\.app(\/docs\/[A-Za-z0-9/_-]*)/g)].map(
    m => m[1],
  );
}

function missingLinks(links: string[]): string[] {
  const built = docsPaths(DOCS_ROOT);
  return links.filter(link => !built.includes(link.replace(/\/$/, '')));
}

function trailingSlashLinks(text: string): string[] {
  // The lookahead is load-bearing, and its absence was a false positive waiting for the first
  // nested docs page (GH#248). Without it the match is not anchored to the end of the URL, so
  // `/docs/compare/vs-followsback` reports its own parent `/docs/compare/` as a slash-terminated
  // link. Every docs URL in llms.txt was one level deep until then, which is the only reason the
  // unanchored form ever read as correct. The third control beside it is the point: a real
  // trailing slash on a nested page is still caught, so this is narrower, not weaker.
  return [
    ...text.matchAll(/https:\/\/safeunfollow\.app\/docs\/[A-Za-z0-9/_-]*\/(?![A-Za-z0-9_-])/g),
  ].map(m => m[0]);
}

/**
 * Every `safeunfollow.app` URL named in the text, `/docs/...` or not — unlike
 * `extractDocsLinks`, which is scoped to `/docs/` on purpose (its job is checking those links
 * resolve to a page this repo builds, and `/` and `/upload` are not docs pages). This one exists
 * to catch a different failure: `llms.txt`'s "Start here" block links to `/` and `/upload`
 * today, and nothing stops a future edit from adding `/results` there too — a URL this same
 * branch tells crawlers to discard (`noindex-routes.ts` / `public/_headers`). A machine reader has
 * no way to know that; it would just start pointing at a page we asked it not to index.
 */
function allSafeunfollowLinks(text: string): string[] {
  return [...text.matchAll(/https:\/\/safeunfollow\.app(\/[A-Za-z0-9/_-]*)/g)].map(m => m[1]);
}

/**
 * Read the same way `noindex-routes.test.ts` and the sitemap artefact gate do, rather than
 * listing `/results` and `/sample` a third time.
 */
const NOINDEXED = shippedNoindexRoutes();

/**
 * `NOINDEXED.matches()` takes a base path with any locale prefix already stripped — that is the
 * contract `scripts/generate-sitemap.ts`'s own `parseUrlPath()` satisfies before calling it. A
 * URL pulled out of prose has not had that done to it, so `/id/results` would sail past a check
 * that only ever asks about `/results`. Derived from `SUPPORTED_LANGUAGES`, the same source
 * `parseUrlPath` reads, rather than a hand-typed locale list — hardcoding one here would recreate
 * the exact drift `2e85694` closed one file over. `en` needs no case: it is never prefixed.
 */
function stripLocalePrefix(path: string): string {
  const match = /^\/([a-z]{2})(\/.*)?$/.exec(path);
  const lang = match?.[1];
  if (lang && lang !== 'en' && (SUPPORTED_LANGUAGES as readonly string[]).includes(lang)) {
    return match?.[2] || '/';
  }
  return path;
}

const BANNED_ENTRIES = [...BANNED_PRIVACY, ...PERFORMANCE_BANNED];

/**
 * One synthetic sentence per `BANNED_ENTRIES` pattern, paired by position, that pattern
 * MUST match — proof the detector can go red before it is trusted to report green on the
 * real, shipped text. Paired with `BANNED_KNOWN_INNOCENTS` below, which none of the
 * patterns may match, so a widened-to-match-everything regex would also be caught.
 */
const BANNED_KNOWN_VIOLATIONS = [
  'This page carries no advertising of any kind.',
  'We set no tracking cookies, ever.',
  'There is no data sharing with anyone, full stop.',
  'No network requests after the page has finished loading.',
  'The site itself does load anonymous page analytics.',
  'Usage statistics (no personal data, GDPR-compliant).',
  'All processing happens locally, so your data never leaves your device.',
  'This was tested and verified against a real 1,000,000-account export.',
  'Filtering completes in <5ms even at full scale.',
  'Search runs at sub-5ms latency.',
];

const BANNED_KNOWN_INNOCENTS = [
  'The site carries advertising and uses privacy-focused analytics for page-level metrics.',
  'Filter speed and search speed are design targets, not measurements.',
  'Designed for exports up to 1,000,000+ accounts.',
  'Open source under the AGPL-3.0 licence.',
];

describe('llms.txt states nothing the docs corpus may not state', () => {
  it('the size budget can reject an oversized file', () => {
    expect(withinSizeBudget(Buffer.byteLength('x'.repeat(LLMS_TXT_MAX_BYTES), 'utf-8'))).toBe(
      false,
    );
  });

  it('the size budget can reject a near-empty file', () => {
    expect(withinSizeBudget(Buffer.byteLength('too short', 'utf-8'))).toBe(false);
  });

  it('the banned-claim detector can go red on the claims it exists to catch', () => {
    const cannotFire = BANNED_ENTRIES.filter(
      (entry, i) => !entry.pattern.test(BANNED_KNOWN_VIOLATIONS[i]),
    ).map(entry => String(entry.pattern));
    expect(cannotFire, `these patterns did not match their own known violation`).toEqual([]);
  });

  it('the banned-claim detector does not fire on true, hedged copy', () => {
    const falsePositives = BANNED_ENTRIES.filter(entry =>
      BANNED_KNOWN_INNOCENTS.some(innocent => entry.pattern.test(innocent)),
    ).map(entry => String(entry.pattern));
    expect(falsePositives, `these patterns fired on innocent copy`).toEqual([]);
  });

  it('the docs-link check can reject a link to a page nothing builds', () => {
    expect(missingLinks(['/docs/this-page-does-not-exist'])).toEqual([
      '/docs/this-page-does-not-exist',
    ]);
  });

  it('the docs-link check accepts a link this repository does build', () => {
    expect(missingLinks(['/docs/faq'])).toEqual([]);
  });

  it('the trailing-slash check can reject a slashed link', () => {
    expect(trailingSlashLinks('See https://safeunfollow.app/docs/faq/ for more.')).toEqual([
      'https://safeunfollow.app/docs/faq/',
    ]);
  });

  it('the trailing-slash check accepts an unslashed link', () => {
    expect(trailingSlashLinks('See https://safeunfollow.app/docs/faq for more.')).toEqual([]);
  });

  it('is published', () => {
    expect(LLMS_TXT_EXISTS, 'public/llms.txt does not exist').toBe(true);
  });

  it('fits the budget a summary file has', () => {
    // 4 KB. Not a standard - a ceiling, so this cannot grow into a second copy of the docs.
    const bytes = Buffer.byteLength(LLMS_TXT_TEXT, 'utf-8');
    expect(withinSizeBudget(bytes), `llms.txt is ${bytes} bytes`).toBe(true);
  });

  for (const banned of BANNED_ENTRIES) {
    it(`makes no claim matching ${banned.pattern}`, () => {
      expect(banned.pattern.test(LLMS_TXT_TEXT), `llms.txt: ${banned.why}`).toBe(false);
    });
  }

  /**
   * Every link is checked against the file that produces the page, not fetched. A fetch would
   * pass against production while this branch links somewhere that does not exist yet, which is
   * the wrong way round for a gate.
   */
  it('links only to docs pages this repository actually builds', () => {
    const links = extractDocsLinks(LLMS_TXT_TEXT);
    expect(links.length, 'llms.txt links to no docs page').toBeGreaterThan(3);
    const missing = missingLinks(links);
    expect(missing, `llms.txt links to pages nothing builds: ${missing.join(', ')}`).toEqual([]);
  });

  it('links to no page through a trailing slash', () => {
    // Same 308 the docs corpus was cleaned of in #184: /docs/faq returns 200, /docs/faq/ redirects.
    const slashed = trailingSlashLinks(LLMS_TXT_TEXT);
    expect(slashed, 'llms.txt links through a redirect').toEqual([]);
  });

  it('the trailing-slash check catches a slash-terminated link', () => {
    expect(trailingSlashLinks('[FAQ](https://safeunfollow.app/docs/faq/)')).toEqual([
      'https://safeunfollow.app/docs/faq/',
    ]);
  });

  it('the trailing-slash check does not read a nested path as a redirect', () => {
    // The false positive GH#248 exposed: before the lookahead, this returned the parent
    // `/docs/compare/`, so the first legitimate two-level docs page failed a gate it obeyed.
    expect(trailingSlashLinks('[X](https://safeunfollow.app/docs/compare/vs-followsback)')).toEqual(
      [],
    );
  });

  it('the trailing-slash check still catches a nested page that does end in a slash', () => {
    // The half that proves the fix narrowed the match rather than disabling it.
    expect(
      trailingSlashLinks('[X](https://safeunfollow.app/docs/compare/vs-followsback/)'),
    ).toEqual(['https://safeunfollow.app/docs/compare/vs-followsback/']);
  });

  it('the noindex check can reject a link to a page we tell crawlers to discard', () => {
    expect(
      allSafeunfollowLinks('See https://safeunfollow.app/results for the account list.').filter(
        path => NOINDEXED.matches(stripLocalePrefix(path)),
      ),
    ).toEqual(['/results']);
  });

  it('the noindex check catches the same page behind a locale prefix', () => {
    expect(
      allSafeunfollowLinks('See https://safeunfollow.app/id/results for the account list.').filter(
        path => NOINDEXED.matches(stripLocalePrefix(path)),
      ),
    ).toEqual(['/id/results']);
  });

  it('links to no page this site tells crawlers not to index, in any locale', () => {
    const offenders = allSafeunfollowLinks(LLMS_TXT_TEXT).filter(path =>
      NOINDEXED.matches(stripLocalePrefix(path)),
    );
    expect(offenders, `llms.txt links to noindexed page(s): ${offenders.join(', ')}`).toEqual([]);
  });
});

describe('isOffendingMatch detector invariants (GH#225, GH#232)', () => {
  const serversEntry = BANNED.find(entry => entry.pattern.source.includes('servers?'))!;

  it('clears a qualified claim when it appears alone', () => {
    expect(isOffendingMatch('No server receives your Instagram export.', serversEntry)).toBe(false);
  });

  it('catches a blanket claim when it appears alone', () => {
    expect(isOffendingMatch('There are no servers anywhere in this stack.', serversEntry)).toBe(
      true,
    );
  });

  it('still catches a blanket claim after a qualified claim in the same document (GH#225)', () => {
    const doc = [
      'No server receives your Instagram export.',
      'There are no servers anywhere in this stack.',
    ].join('\n');
    expect(isOffendingMatch(doc, serversEntry)).toBe(true);
  });

  it('does not bridge a negation and noun across a markdown table cell boundary (GH#225)', () => {
    const row = '| 🔒 100% local (no upload) | ⚠️ Upload to cloud servers |';
    expect(isOffendingMatch(row, serversEntry)).toBe(false);
  });

  it('does not let a qualifier in a neighbouring table cell excuse a blanket cell (GH#225)', () => {
    expect(isOffendingMatch('| Your export stays local | No servers |', serversEntry)).toBe(true);
    expect(isOffendingMatch('| No servers | Your export stays local |', serversEntry)).toBe(true);
  });

  it('treats "nothing" as a negation (GH#232)', () => {
    expect(isOffendingMatch('Nothing is uploaded to any server.', serversEntry)).toBe(true);
  });

  it('accepts a subject-first qualified sentence when the subject precedes the negation', () => {
    expect(isOffendingMatch('Your export is never uploaded to any server.', serversEntry)).toBe(
      false,
    );
    expect(
      isOffendingMatch('| **Claim** | The export is never sent to a server. |', serversEntry),
    ).toBe(false);
  });

  it('does not let a subject in a preceding sentence qualify a blanket next sentence', () => {
    expect(
      isOffendingMatch('Your export stays local. No servers are used.', serversEntry),
    ).toBe(true);
  });
});

describe('canonical PrivacyPolicy.tsx claims (GH#232)', () => {
  const entryFor = (fragment: string): BannedEntry => {
    const found = BANNED.find(entry => entry.pattern.source.includes(fragment));
    expect(found, `BANNED entry containing ${fragment} not found`).toBeDefined();
    return found!;
  };

  it('extracts rendered policy text', () => {
    expect(PRIVACY_POLICY_TEXT.length).toBeGreaterThan(2000);
  });

  it('keeps a Prettier-wrapped qualified JSX paragraph green', () => {
    const text = extractRenderedBlocks(
      '<p>no server receives your\n    Instagram export</p>',
    );
    expect(isOffendingMatch(text, entryFor('servers?'))).toBe(false);
  });

  it('catches injected blanket ads and paywall claims', () => {
    const text = extractRenderedBlocks('<p>we show no ads and there is no paywall</p>');
    expect(isOffendingMatch(text, entryFor('\\bads\\b'))).toBe(true);
    expect(isOffendingMatch(text, entryFor('paywalls?'))).toBe(true);
  });

  it('catches injected "Nothing is uploaded to any server."', () => {
    const text = extractRenderedBlocks('<p>Nothing is uploaded to any server.</p>');
    expect(isOffendingMatch(text, entryFor('servers?'))).toBe(true);
  });

  it('catches injected blanket collect and logs claims', () => {
    expect(
      isOffendingMatch(extractRenderedBlocks('<p>We never collect data.</p>'), entryFor('collect')),
    ).toBe(true);
    expect(
      isOffendingMatch(extractRenderedBlocks('<p>We keep zero logs.</p>'), entryFor('logs?')),
    ).toBe(true);
  });

  it('still checks each list item independently and flags unqualified collect lists', () => {
    const withBlanketSibling = extractRenderedBlocks(
      '<p>We never collect:</p><ul><li>Any content from your Instagram export</li><li>We show no ads</li></ul>',
    );
    expect(isOffendingMatch(withBlanketSibling, entryFor('\\bads\\b'))).toBe(true);

    const unqualifiedCollect = extractRenderedBlocks(
      '<p>We never collect:</p><ul><li>analytics</li></ul>',
    );
    expect(isOffendingMatch(unqualifiedCollect, entryFor('collect'))).toBe(true);
  });

  it('captures text placed directly inside a bare div', () => {
    const bareDiv = extractRenderedBlocks('<div>we show no ads here</div>');
    expect(isOffendingMatch(bareDiv, entryFor('\\bads\\b'))).toBe(true);
  });

  for (const entry of BANNED) {
    it(`PrivacyPolicy.tsx never claims ${String(entry.pattern)} — ${entry.why}`, () => {
      expect(isOffendingMatch(PRIVACY_POLICY_TEXT, entry), entry.why).toBe(false);
    });
  }

  for (const { pattern, why } of BANNED_PRIVACY) {
    it(`PrivacyPolicy.tsx never claims ${String(pattern)} — ${why}`, () => {
      expect(pattern.test(PRIVACY_POLICY_TEXT), why).toBe(false);
    });
  }

  for (const entry of PERFORMANCE_BANNED) {
    it(`PrivacyPolicy.tsx never claims ${String(entry.pattern)} — ${entry.why}`, () => {
      expect(entry.pattern.test(PRIVACY_POLICY_TEXT), entry.why).toBe(false);
    });
  }
});
