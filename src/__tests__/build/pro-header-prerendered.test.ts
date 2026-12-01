import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { expect, it } from 'vitest';
import { describeDist } from '../utils/dist-gate';

/**
 * v1.8 · 06: the Pro button is in the header of every page, including the
 * prerendered HTML a reader sees before hydration. `data-pro-header` is the
 * marker; the control is the English bundle's own label next to it, inside the
 * ProChip pill with its decorative mark. It is prerendered busy: the status lives
 * in localStorage, which no prerender can read.
 */
const dist = resolve(__dirname, '../../../dist');
const built = existsSync(join(dist, 'index.html'));

describeDist('the Pro header button is prerendered', built, () => {
  it.each(['index.html', 'ru.html', 'upload.html'])('is in %s', page => {
    const html = readFileSync(join(dist, page), 'utf8');
    expect(html).toMatch(
      /<button[^>]*\bdata-pro-header\b[^>]*><span class="pro-chip [^"]*">(?:(?!<\/button>).)*>Pro<\/span><\/button>/
    );
    expect(html).toMatch(/<button(?=[^>]*\bdata-pro-header\b)[^>]*\baria-busy="true"/);
  });
});
