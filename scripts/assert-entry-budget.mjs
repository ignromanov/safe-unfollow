/**
 * Fails when the entry bundle grows past its budget. Without this, one new static import
 * at the root of the module graph silently puts back what this task removed, and nothing
 * in the test suite notices.
 *
 * Usage: see `.github/workflows/ci.yml`'s build step for the environment this needs, and the
 * error messages below for what happens without it.
 *
 * ## Why the environment is mandatory
 *
 * Vite substitutes `import.meta.env.VITE_*` at build time. Unset, each folds to a constant,
 * the guard reading it folds too, and Rollup eliminates the code path behind it. Two whole
 * revenue surfaces leave the bundle that way, and both were measured absent, not assumed:
 *
 *   VITE_DODO_CHECKOUT_URL  gates the paid export path (`src/lib/export/unlock.ts`)
 *   VITE_DODO_PRODUCT_MONTH gate the per-pass checkout link (`passProductId` in
 *   VITE_DODO_PRODUCT_YEAR  `src/lib/export/pro-plans.ts`): unset, `buildCheckoutUrl` folds to
 *                           `null` and its whole body leaves the chunk -- measured 2026-11-29 on
 *                           ab07d66 at 935 bytes (v1.8 · 07 · цены (код))
 *   VITE_ADSENSE_CLIENT     gates every ad, because `eligible` in `AdSlot.tsx` starts with
 *                           `Boolean(client)` and `AdSlot` is the sole injector of
 *                           adsbygoogle.js -- with the client unset the whole branch folds
 *                           and even the string `adsbygoogle.js` is gone
 *
 * Measured on 2026-09-09, both artefacts of commit 2f81de0:
 *
 *   CI     (unset)  app-D3zGKkYn.js  424462 bytes  -- green against a 428700 budget
 *   Vercel (set)    app-DciMtuoj.js  428939 bytes  -- 239 bytes ABOVE that same budget
 *
 * Different content hashes from one source: the file Vercel serves had passed through no gate
 * in this repository. `redirect_url`, `adsbygoogle`, `adsbygoogle.js` and `ca-pub` each occur
 * once in the shipped chunk and zero times in a build made here, where no `.env` exists --
 * with `safeunfollow` present in both as the control proving the search read both files.
 *
 * ## The control below, and why it reads the environment rather than a literal
 *
 * A gate that greps for a string copied out of `unlock.ts` goes quietly blind the day that
 * string is renamed. So the marker is each *configured value itself*: we set the variable, so
 * the built chunk must contain it. That fact lives in the environment, is read from there, and
 * cannot drift. It separates the two ways this gate can measure the wrong thing: a variable is
 * unset, or it is set and the path it gates did not survive the build. It also makes the
 * workflow's `${{ env.* }}` indirection safe to rely on -- an expansion that silently produced
 * an empty string reds this gate by name instead of shrinking its subject back.
 *
 * ## What builds the artefact changes its size; what varies is which pair differs
 *
 * All of `2f81de0`, measured 2026-09-09:
 *
 *   CI, variables unset, Node 22        424462
 *   local, shaped, Node 24              427601  app-CziQ4DYl.js
 *   CI, shaped, Node 22                 427601  app-CziQ4DYl.js  <- same content hash
 *   Vercel, shaped, real values         428939
 *
 * ⛔ The third row falsified a prediction written into this file twenty minutes before CI
 * printed it. Applying GH#235's measured ~332-byte local-heavier offset predicted 427269; CI
 * produced a byte-identical file, same content hash. So that offset is not a standing property
 * of the two toolchains -- whatever produced it on GH#235's commit (an install difference is
 * the likelier candidate than the Node version) was not present here. **Do not carry it into a
 * prediction; measure the pair you care about.**
 *
 * Vercel remains ~1337 bytes heavier than both on the same source, with placeholder values
 * within one byte of the real ones, and nobody in this repository configures that toolchain.
 * GH#245.
 *
 * The placeholder URL's length is part of the number. It was chosen to sit within one byte
 * of the configured value's: 62 characters against production's 63, so the two artefacts
 * differ in that literal by a single byte and in nothing else the bundler can see.
 *
 * ## The number
 *
 * It lives in package.json's `perf:budget` script and is not repeated here -- a note restating
 * it was wrong within a day of the value moving once already (2026-09-09, #239). What belongs
 * here is the base and the rule, so the next person can re-derive rather than guess:
 *
 *   base   a production-shaped build of `main`, measured on the machine deriving it
 *   rule   base x 1.01, rounded up to a whole hundred
 *
 * Raised 2026-12-20 to 364400 by the operator's decision, not by the rule above: the v3 export
 * guide (#428) redrew the home page's HowTo section, which is prerendered and so in the entry.
 * Its path panel, logo finish and date card cost 3126 bytes (363826 on the branch, CI env),
 * after cn() was taken out of it, which had pulled tailwind-merge in (~31 KB). The section now
 * sends phones to the Instagram app, where ~81% of uploads come from. Headroom is ~570 bytes,
 * well under the 1% the rule leaves: re-derive from `main` once #428 is merged.
 *
 * Last derived 2026-11-14 from a base of 322204: `/privacy` and `/terms` became route chunks
 * (v1.8 task 01), which changed the bundle's shape again. Derived 2026-10-25 (GH#292) from
 * 350486, when `/results` and `/sample` became route chunks. Before that it was derived 2026-09-09 from 427601,
 * which CI reproduced exactly. Either way the ceiling sits ~1% above the number the gate itself
 * prints. That still catches what the gate
 * guards against, because an accidental static import of a library is ten kilobytes and upward,
 * not five hundred bytes.
 * ⛔ Re-derive when the *shape* of the bundle changes, not when a diff happens to exceed it:
 * raising the ceiling by whatever your change cost is the one move the failure suggests and
 * the one that spent the previous ratchet down to 45 bytes.
 *
 * History: it was a ratchet set to a 2026-06 build, and by 2026-09-09 `main` measured 423195
 * against a budget of 423240. Forty-five bytes of headroom is not a budget: at that margin
 * the gate stops reporting on the thing it was written for and starts reporting on the length
 * of Tailwind class names. It failed two PRs whose growth was 521 and 746 bytes and contained
 * no new import at all -- 63 occurrences of `text-primary` becoming `text-primary-strong`
 * plus eleven `dark:` variants accounted for 749 of those bytes on their own. It was
 * re-derived to 428700 the same day, arithmetically correctly, from the wrong subject: a
 * bundle with neither the checkout path nor the ad injector in it.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const max = Number(process.argv[2]);
if (!Number.isFinite(max)) throw new Error('usage: assert-entry-budget.mjs <maxBytes>');

/**
 * Variables whose value was measured *present* in the shipped entry chunk and *absent* from
 * a build made without it (2026-09-09, commit 2f81de0). Each gates a whole code path, so an
 * unset one does not merely change a runtime branch -- it removes the code from the file this
 * script weighs. They are named here rather than in the workflow because it is this script
 * that requires them; the workflow only satisfies the requirement.
 *
 * The two AdSense slot ids shape the build as well and are set alongside these in ci.yml, but
 * they are not listed: nothing measured says their values reach `app-*.js` rather than a route
 * chunk, and a control that can red on a correct build is worse than one gap fewer.
 */
const ENTRY_SHAPING_VARS = [
  'VITE_DODO_CHECKOUT_URL',
  'VITE_DODO_PRODUCT_MONTH',
  'VITE_DODO_PRODUCT_YEAR',
];
const BUILD_SHAPING_VARS = ['VITE_ADSENSE_CLIENT'];
const SHAPING_VARS = [...ENTRY_SHAPING_VARS, ...BUILD_SHAPING_VARS];

const missing = SHAPING_VARS.filter(name => !process.env[name]);
if (missing.length > 0) {
  console.error(
    `unset: ${missing.join(', ')}\n` +
      'Each of those is substituted at build time, so with it unset Rollup eliminated the\n' +
      'code behind it and the build this would measure does not contain that path at all.\n' +
      'Its size is therefore not a bound on the file users download. Set them, rebuild, and\n' +
      "re-run. For a number comparable to CI use the values ci.yml's build step sets: the\n" +
      'budget includes their lengths.'
  );
  process.exit(1);
}

const dist = path.resolve('dist');
const assets = path.join(dist, 'assets');
const manifest = JSON.parse(readFileSync(path.join(dist, '.vite/manifest.json'), 'utf8'));
const entry = readdirSync(assets).filter(f => /^app-.*\.js$/.test(f));
if (entry.length !== 1) throw new Error(`expected exactly one app-*.js, found ${entry.length}`);

// Sum the entry chunk AND its static imports closure from the Vite manifest, so splitting code
// into a statically-imported vendor chunk (like the former radix-core/icons/utils chunks) cannot
// hide initial-load JS growth from this budget.
const entryFiles = new Set();
const walkStatic = key => {
  const rec = manifest[key];
  if (!rec || entryFiles.has(rec.file)) return;
  entryFiles.add(rec.file);
  rec.imports?.forEach(walkStatic);
};
walkStatic('index.html');
if (entryFiles.size === 0) entryFiles.add(`assets/${entry[0]}`);

const size = [...entryFiles].reduce((sum, file) => sum + statSync(path.join(dist, file)).size, 0);
const entryContents = readFileSync(path.join(assets, entry[0]), 'utf8');

const eliminatedFromEntry = ENTRY_SHAPING_VARS.filter(
  name => !entryContents.includes(process.env[name])
);
const allJsFiles = readdirSync(assets).filter(f => f.endsWith('.js'));
const eliminatedFromBuild = BUILD_SHAPING_VARS.filter(
  name => !allJsFiles.some(f => readFileSync(path.join(assets, f), 'utf8').includes(process.env[name]))
);
const eliminated = [...eliminatedFromEntry, ...eliminatedFromBuild];
if (eliminated.length > 0) {
  console.error(
    `dist/assets/*.js does not contain the configured value of: ${eliminated.join(', ')}\n` +
      'So this dist/ was not built with the environment that is set right now. Either the\n' +
      'build predates these variables, or the path each one gates was eliminated.\n' +
      'Rebuild first and re-run.'
  );
  process.exit(1);
}

const label = entryFiles.size === 1 ? entry[0] : [...entryFiles].join(' + ');
console.log(`${label}: ${size} bytes (budget ${max})`);
if (size > max) {
  console.error(`entry bundle exceeds budget by ${size - max} bytes`);
  process.exit(1);
}
