import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { SUPPORTED_LANGUAGES } from '@/config/languages';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf-8');

const SURFACES = [
  'docs/instagram-export.md',
  'docs/user-guide.md',
  'docs/troubleshooting.md',
  'docs/faq.md',
  'docs/_includes/faq-page-schema.html',
  'README.md',
];

/** The guide asks for the full export. The narrow one is advice for a file the browser cannot open. */
const NARROW = /only\W{0,8}(check |select )?\W{0,4}"?Followers and following|Some of your information/i;

describe('every surface gives the same export instruction as the guide', () => {
  it('recognises the retired wording', () => {
    expect('Select only "Followers and following"').toMatch(NARROW);
    expect('check **ONLY "Followers and following"**').toMatch(NARROW);
    expect('- Chose only the "Followers and Following" section'.replace('the ', '')).toMatch(NARROW);
  });

  it.each(SURFACES)('%s asks for followers only where the file is too large', path => {
    const narrow = read(path)
      .split(/\n(?=#{2,4} )/)
      .filter(block => NARROW.test(block));
    for (const block of narrow) expect(block).toMatch(/too large|out of memory/i);
  });

  it.each(SURFACES)('%s promises no file in the email', path => {
    expect(read(path)).not.toMatch(
      /wait for (the|Instagram's|an?) e?-?mail|emails? (you|your data)|from the provided link|(in|from) (the|Meta's) email/i
    );
  });

  it.each(SUPPORTED_LANGUAGES)('%s FAQ sends nobody to followers only or to a Meta email', lang => {
    const { items } = JSON.parse(read(`src/locales/${lang}/faq.json`)) as {
      items: Record<string, { answer: string }>;
    };
    const upload = JSON.parse(read(`src/locales/${lang}/upload.json`)) as {
      diagnostic: { errors: { NOT_INSTAGRAM_EXPORT: { fix: string } } };
    };
    // "…: Export your information › Available downloads › Download." The FAQ names the same place.
    const available = upload.diagnostic.errors.NOT_INSTAGRAM_EXPORT.fix.split(' › ')[1];
    expect(items.downloadTime.answer).toContain(available);
    expect(items.mobileUse.answer).toContain(available);
    expect(items.howToFind.answer).not.toContain('JSON');
  });
});
