import { describe, expect, it } from 'vitest';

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
    }
  });
});

// The rival anchor ("similar trackers charge $5–10 a month") was retired with the
// local price grid in v1.8 · 07 · цены (код): next to "$7.99 for 30 days" it suggests
// we cost the same (lumen-cro). Then v1.8 · 06 replaced the paywall and the checkout
// handoff with the Pro sheet, and 11 · выбор формата left nothing reading
// `export.paywall` or `export.checkout`. Both are deleted rather than kept as dead
// copy, and this is what keeps them deleted: a key nobody renders is still translated,
// reviewed and pinned, and the day something renders it again it brings back whatever
// it last said — the rival anchor, a $7 price, a 30-day window.
describe('retired paywall and checkout copy', () => {
  it('carries no export.paywall or export.checkout in any supported language', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const exportCopy = bundleFor(language).export as Record<string, unknown>;

      expect(exportCopy, `${language} still has export.paywall`).not.toHaveProperty('paywall');
      expect(exportCopy, `${language} still has export.checkout`).not.toHaveProperty('checkout');
    }
  });
});

// The refund promise is the counterparty to the price: it is stated where the buyer
// pays — the Pro sheet, `pro.sheet.refund` — and mirrored in the Terms of Service
// (§2.1, pinned by TermsOfService.test), and the two must say the same window. The
// sheet makes the address a mailto link, so a locale that drops the placeholder loses
// the link and leaves the buyer no way to ask. ProSheet.test checks the English render;
// this is the ten-language half, moved here from `export.paywall.refund` when the
// paywall was deleted.
//
// 30 → 14 on 2026-11-30 (velum-cdpo, v1.8 В5): the purchase UI moves first and
// the Terms of Service §2.1 follow in v1.8 task 07b, so until 07b lands the two
// windows disagree and TermsOfService.test still pins the old one.
const COMMON_BUNDLES = import.meta.glob<Record<string, unknown>>('../../locales/*/common.json', {
  eager: true,
  import: 'default',
});

function commonFor(language: string): Record<string, any> {
  const entry = Object.entries(COMMON_BUNDLES).find(([path]) => path.includes(`/${language}/`));
  if (!entry) throw new Error(`no common.json for ${language}`);
  return entry[1] as Record<string, any>;
}

describe('refund copy', () => {
  const WINDOW_DAYS = '14';

  it('gives every language the refund address and the same window', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const refund = String(commonFor(language).pro?.sheet?.refund ?? '');

      expect(refund, `${language} pro.sheet.refund names the address`).toContain('{{email}}');
      expect(
        refund.match(/\d+/g) ?? [],
        `${language} pro.sheet.refund states the window`
      ).toContain(WINDOW_DAYS);
    }
  });
});

// The activation limit lives in Dodo's dashboard and, since v1.8, is not one number.
// Its pre-purchase statement went with `export.paywall.terms`; what is left here is the
// licence screen every pass shares.
describe('licence key-note copy', () => {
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
