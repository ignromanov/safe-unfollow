import { describe, expect, it } from 'vitest';

import { currencyAmountIn } from '@/__tests__/utils/currency';
import { SUPPORTED_LANGUAGES } from '@/config/languages';

const BUNDLES = import.meta.glob<Record<string, unknown>>('../../locales/*/results.json', {
  eager: true,
  import: 'default',
});

function bundleFor(language: string): Record<string, any> {
  const entry = Object.entries(BUNDLES).find(([path]) => path.includes(`/${language}/`));
  if (!entry) throw new Error(`no results.json for ${language}`);
  return entry[1] as Record<string, any>;
}

/** The price exactly as this locale spells it, symbol placement included. */
function priceTokenIn(text: string): string | undefined {
  return /\d+(?:[.,]\d{2})?\s*\$|\$\s*\d+(?:[.,]\d{2})?/.exec(text)?.[0];
}

/**
 * The names a string asks its renderer to fill.
 *
 * The name is taken up to the first comma so i18next's formatting suffix
 * (`{{count, number}}`) is read as the value it names rather than as a value
 * nothing supplies.
 */
function placeholdersIn(text: string): string[] {
  return [...text.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)]
    .map(match => (match[1] ?? '').split(',')[0]?.trim() ?? '')
    .sort();
}

// The price lives in Dodo's dashboard, so no test can prove the copy matches
// what the buyer is actually charged. What a test can prove is that no locale
// drifts away from the others — which is what this file has always done, and
// what it still does. Only the shape of agreement changed.
//
// It used to be "all ten quote $7". That premise died when the price stopped
// being one number: a buyer in Jakarta is charged Rp50.000 and one in Manila
// ₱150, resolved from the browser's timezone at render time (country-price.ts).
// A bundle that spelled any of those out would be right for one country and a
// false advertisement in the other nine, so the amount left the bundles
// entirely and `{{price}}` took its place. The invariant is now the stronger
// one: the copy states the price it is *given*, and states no other.
//
// The original risk is unchanged and is why the sweep is still ten-wide. The
// price moved $3 → $7 by a regex over files whose currency formats differ
// (`$7`, `7 $`, `7$`); a locale missed by such a sweep advertises a price this
// product does not sell at. A locale missed by this change does something
// worse — it quotes dollars to a reader being charged rupiah.
//
// 2026-11-29, v1.8 · 07 · цены (код): the local grid is gone and every reader
// sees one dollar price per pass (`formatPassPrice`). The invariant stands for
// the same reason it did before: the amount lives in Dodo and in one constant,
// never in a bundle.
describe('paywall price copy', () => {
  it('interpolates the price rather than spelling it out, in every language', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const paywall = bundleFor(language).export?.paywall;

      expect(paywall?.terms, `${language} terms`).toBeTruthy();
      expect(paywall?.cta, `${language} cta`).toBeTruthy();

      for (const text of [paywall.terms, paywall.cta]) {
        expect(String(text), `${language} takes the price as a value`).toContain('{{price}}');
        expect(
          currencyAmountIn(String(text)),
          `${language} hardcodes an amount in "${text}"`
        ).toBeUndefined();
      }
    }
  });

  // The trigger carried "· $7" for exactly as long as its click opened a
  // paywall instead of downloading anything: a bare download glyph that bills
  // you is a trick, and the price was the honest fix. Now the click hands over
  // a real file, so a price on the button would be the lie in the other
  // direction — charging nothing and appearing to charge $7.
  it('never prices the trigger, because the click delivers a file', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const trigger = String(bundleFor(language).export.trigger);

      expect(trigger, `${language} trigger`).toBeTruthy();
      expect(priceTokenIn(trigger), `${language} trigger must not quote a price`).toBeUndefined();
    }
  });
});

// The cap is a product decision that lives in one constant. A locale that
// spells the number out instead of interpolating it keeps advertising ten rows
// after the constant moves, and no type or test would notice — the string is
// still a valid string.
describe('paywall sample-size copy', () => {
  it('interpolates the row cap rather than hardcoding it', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      // The format dialog states the cap three times since v1.8 · 11: on the free
      // button, in the note under the title, and on the receipt naming the file the
      // free download just wrote. All three interpolate FREE_EXPORT_ROWS.
      const dialog = bundleFor(language).export.dialog;
      expect(String(dialog.downloadSample), `${language} downloadSample`).toContain('{{rows}}');
      expect(String(dialog.sampleNote), `${language} sampleNote`).toContain('{{rows}}');
      expect(String(dialog.sampleNote), `${language} sampleNote`).toContain('{{count}}');
      const savedCapped = String(dialog.savedSampleBody);
      expect(savedCapped, `${language} savedSampleBody`).toContain('{{rows}}');
      expect(savedCapped, `${language} savedSampleBody`).toContain('{{total}}');

      // The third placeholder, guarded for a different reason than the other
      // two. `{{filename}}` is the only value on this screen the *user*
      // controls, and the renderer wraps it in bidi isolates before handing it
      // over. A locale that drops the placeholder does not merely lose the
      // filename — it loses the isolation with it, and the sentence stops
      // naming the file it exists to name.
      expect(savedCapped, `${language} savedSampleBody`).toContain('{{filename}}');

      // `gap` is the one line that survives the bar being hidden from assistive
      // technology, so it is the only statement of the boundary a screen reader
      // reaches. It states both ends: how many accounts the free report lists,
      // and the total the export takes. A locale that spells either out keeps
      // saying "10" after the constant moves, to the one reader who cannot check
      // it against the picture.
      const gap = String(bundleFor(language).export.paywall.gap);
      expect(gap, `${language} paywall.gap`).toContain('{{rows}}');
      expect(gap, `${language} paywall.gap`).toContain('{{total}}');

      // The legend labels the segment whose width is computed from the same
      // constant, so a hardcoded count here contradicts the picture beside it
      // rather than merely going stale.
      const legend = String(bundleFor(language).export.paywall.legendSample);
      expect(legend, `${language} paywall.legendSample`).toContain('{{rows}}');
    }
  });

  // The headline stopped interpolating when the numerals moved into the hero
  // pair, and i18next leaves an unknown placeholder in the output verbatim. A
  // locale left on the old string therefore shows a buyer literal `{{rows}}` on
  // the screen that asks for money — valid JSON, valid string, visible bug.
  // `instantNote` is in the sweep too: it lives in this namespace but is
  // rendered by `LicenseDialog`, and it takes no values either.
  //
  // Stated per key rather than as a flat whitelist of key names, which is a
  // change the price forced and would have been worth making anyway. A
  // whitelist answers "may this key interpolate?" — and once `cta` and `terms`
  // are on it, a locale that drops `{{price}}` and leaves `{{rows}}` in its
  // place passes, as does one that drops the placeholder from `cta` entirely
  // while another key on the list still has one. Naming the values each key
  // takes answers the question the renderer actually asks, in both directions:
  // nothing unfilled reaches the screen, and nothing the renderer supplies goes
  // unstated. An empty list is a real entry — it says this key takes no values.
  it('takes exactly the values its renderer supplies, and no others', () => {
    const VALUES: Record<string, string[]> = {
      cta: ['price'],
      terms: ['price'],
      refund: ['email'],
      gap: ['rows', 'total'],
      legendSample: ['rows'],
    };

    for (const language of SUPPORTED_LANGUAGES) {
      const paywall = bundleFor(language).export.paywall as Record<string, string>;

      for (const [key, value] of Object.entries(paywall)) {
        expect(placeholdersIn(String(value)), `${language} paywall.${key}: "${value}"`).toEqual(
          VALUES[key] ?? []
        );
      }
    }
  });

  // The label sits under a numeral the component renders, and the two are read
  // as one sentence — Radix takes the dialog's accessible name from both. A
  // locale that writes its own count into the label ("1.284 Konten") states a
  // number that is true for one reader and wrong for everybody else, and it is
  // too short for a reviewer to notice it drifting.
  it('keeps the list label free of counts', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const label = String(bundleFor(language).export.paywall.listLabel);

      expect(label, `${language} listLabel`).toBeTruthy();
      expect(/\d/.test(label), `${language} listLabel: "${label}"`).toBe(false);
    }
  });
});

// The rival anchor ("similar trackers charge $5–10 a month") is retired with
// the local price grid in v1.8 · 07 · цены (код): next to "$7.99 for 30 days"
// it suggests we cost the same (lumen-cro). A locale that keeps the key would
// bring the comparison back the day anything renders it again.
describe('paywall contrast anchor (retired)', () => {
  it('carries no rival comparison in any supported language', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const paywall = bundleFor(language).export.paywall as Record<string, string>;

      expect(paywall, `${language} still has export.paywall.subtitle`).not.toHaveProperty(
        'subtitle'
      );
    }
  });
});

// The refund promise is the counterparty to the price: it is stated in the
// purchase UI, mirrored in the Terms of Service (§2.1, pinned by
// TermsOfService.test), and the two must say the same window. PaywallModal
// splits this string on the address to make it a mailto link, so a locale that
// drops the placeholder loses the link and leaves the buyer no way to ask.
//
// 30 → 14 on 2026-11-30 (velum-cdpo, v1.8 В5): the purchase UI moves first and
// the Terms of Service §2.1 follow in v1.8 task 07b, so until 07b lands the two
// windows disagree and TermsOfService.test still pins the old one.
describe('paywall refund copy', () => {
  const WINDOW_DAYS = '14';

  it('gives every language the refund address and the same window', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const refund = String(bundleFor(language).export.paywall.refund);

      expect(refund, `${language} refund names the address`).toContain('{{email}}');
      expect(refund.match(/\d+/g) ?? [], `${language} refund states the window`).toContain(
        WINDOW_DAYS
      );
    }
  });
});

// The activation limit lives in Dodo's dashboard, so this can no more prove the
// number is right than the price test can. What it prevents is the state this
// copy was written to fix: the limit is real and was stated nowhere, so a buyer
// met it for the first time as a `limit_reached` error on their fourth browser —
// a dispute, at roughly five sales each, that the sentence costs nothing to
// avoid. A locale that drops it sells the same licence without the term.
//
// Read against the authority on 2026-09-15 for the first time, because GH#139
// turned on whether the number was even right: all four live keys on the product
// report `activations_limit: 3`. It was, and the noun beside it was not — the
// entitlement is one activation per browser profile, not per device, and the
// copy said "devices" on every surface that sold it.
//
// Not interpolated, and that is a decision rather than an omission. "Pass it as
// {{limit}}" is the obvious suggestion and it is wrong in this corpus: a cardinal
// in Arabic agrees with its noun across three classes (1, 2, 3-10, 11+) and in
// Russian across three more, so a placeholder would render correct copy for 3 and
// ungrammatical copy for anything else — breaking at exactly the moment the
// interpolation exists to help. The number stays written out; this is what stops
// it drifting instead.
describe('paywall activation-limit copy', () => {
  const ACTIVATIONS_LIMIT = '3';

  // `license.blockedTitle` carries the same number and is deliberately not swept:
  // `ar` and `id` spell it as a word there, so a digit sweep would either fail
  // them or need a per-language list of spelled numerals — a gate that has to
  // read the language, which is the shape ruled against in
  // claim-key-source-freshness.test.ts. One surface is covered in all ten
  // languages; `blockedTitle` is covered in none, which is the honest split.
  // `license.keyNote` left this list on 2026-11-30 — see the test below.
  it('states the same activation limit in every supported language', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const exportCopy = bundleFor(language).export;

      const surfaces: readonly (readonly [string, string])[] = [
        ['paywall.terms', String(exportCopy.paywall.terms)],
      ];

      for (const [name, text] of surfaces) {
        // Any digit that is not part of the price — the price test owns that one.
        const withoutPrice = text.replace(/\d+(?:[.,]\d{2})?\s*\$|\$\s*\d+(?:[.,]\d{2})?/g, '');
        const numbers = withoutPrice.match(/\d+/g) ?? [];

        expect(
          numbers,
          `${language} ${name} no longer states the activation limit. If the Dodo product changed, move ACTIVATIONS_LIMIT and all ten locales in the same commit; if the sentence was reworded, put the number back. Current text: "${text}"`
        ).toContain(ACTIVATIONS_LIMIT);
      }
    }
  });

  // v1.8 sells passes, and the limit is no longer one number: 3 on the 30-day
  // pass, 30 on the year pass and on the legacy keys (raised by the operator).
  // `keyNote` sits on the screen every pass shares, so any digit in it is wrong
  // for somebody — "up to 3 browsers" told a year-pass buyer a third of the truth.
  // The gate that used to demand the 3 here now forbids any digit; the old
  // sentence fails it, which is what proves it can still go red.
  it('keeps the activation limit out of the key note shared by every pass', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const keyNote = String(bundleFor(language).export.license.keyNote);

      expect(
        keyNote.match(/\d+/g) ?? [],
        `${language} license.keyNote states a number, and no single activation limit is true for every pass. Current text: "${keyNote}"`
      ).toEqual([]);
    }
  });
});

// The handoff restates the purchase at the moment the reader leaves for a
// third-party domain, which makes it the last place a wrong number can be
// corrected — and the first place a translator sees the price out of context.
// Two things are pinned, and the second is the one nothing else in this repo
// checks: a dropped `{{rows}}` renders the literal braces to the buyer, and no
// locale gate catches a lost interpolation (GH#70's neighbour).
describe('checkout handoff summary', () => {
  // This is the last screen we own before the reader is on the processor's
  // domain, so it is also the last place our number can be checked against
  // theirs — and the two are now the same number by construction, both read off
  // one resolved country. A hardcoded amount here would be the one place the
  // buyer could catch us contradicting the page they are about to land on.
  it('interpolates the price rather than spelling it out, in every language', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const summary = String(bundleFor(language).export.checkout.summary);

      expect(summary, `${language} handoff summary takes the price as a value`).toContain(
        '{{price}}'
      );
      expect(
        currencyAmountIn(summary),
        `${language} handoff summary hardcodes an amount: "${summary}"`
      ).toBeUndefined();
    }
  });

  it('keeps the row-count placeholder every language interpolates', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const summary = String(bundleFor(language).export.checkout.summary);

      expect(summary, `${language} handoff summary names the row count`).toContain('{{rows}}');
    }
  });
});
