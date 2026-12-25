/**
 * Every key of the English results bundle is read by some code. A key counts as read when a source
 * file holds it as a string, or as a template with one segment in each hole. The source is parsed,
 * so a key named only in a comment does not count.
 *
 * It overlooks two things. A template hides its whole level: `badges.${key}` reads every badge there
 * is, used or not. And a string with the same spelling counts as a read wherever it stands, even if
 * it is no translation key.
 */
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import resultsEN from '@/locales/en/results.json';
import { foldPlurals } from '@tests/utils/plural-keys';

const SOURCES = import.meta.glob<string>(
  ['../../**/*.{ts,tsx}', '!../../__tests__/**', '!../../locales/**'],
  { eager: true, query: '?raw', import: 'default' }
);

/** Nothing read these before the results panel was built; they are left for a cleanup of their own. */
const UNUSED_BEFORE = [
  'list.viewProfile',
  ...['accounts', 'ariaLabel', 'resultsCount', 'time'].map(key => `search.${key}`),
  'rescue.collapsed.cta',
  ...['manychat', 'later'].map(key => `rescue.tools.${key}`),
  ...['freeTrial7', 'freeTrial14', 'freeContacts'].map(key => `rescue.price.${key}`),
  ...['creators50k', 'businesses1m', 'users7m'].map(key => `rescue.social.${key}`),
];

const keyPaths = (node: object, prefix = ''): string[] =>
  Object.entries(node).flatMap(([key, value]) =>
    typeof value === 'string' ? [prefix + key] : keyPaths(value as object, `${prefix}${key}.`)
  );
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const literals = new Set<string>();
const templates: RegExp[] = [];

function collect(node: ts.Node): void {
  if (ts.isStringLiteralLike(node)) literals.add(node.text);
  // Without a dotted start, `${a}.${b}` would read every key there is.
  if (ts.isTemplateExpression(node) && node.head.text.includes('.')) {
    const parts = [node.head.text, ...node.templateSpans.map(span => span.literal.text)];
    templates.push(new RegExp(`^${parts.map(escape).join('[^.]+')}$`));
  }
  ts.forEachChild(node, collect);
}

for (const [path, text] of Object.entries(SOURCES)) {
  collect(ts.createSourceFile(path, text, ts.ScriptTarget.Latest));
}

const unread = (keys: string[]) =>
  keys.filter(key => !literals.has(key) && !templates.some(template => template.test(key)));

describe('results keys', () => {
  const keys = foldPlurals(keyPaths(resultsEN));

  it('are all read by some code', () => {
    expect(unread(keys).filter(key => !UNUSED_BEFORE.includes(key))).toEqual([]);
  });

  it('allows only keys that still exist and are still unread', () => {
    expect(unread(keys.filter(key => UNUSED_BEFORE.includes(key))).sort()).toEqual(
      [...UNUSED_BEFORE].sort()
    );
  });

  it('control: reports a key nobody reads, and accepts a templated one', () => {
    expect(literals.has('header.fileInfo')).toBe(true);
    expect(literals.has('badges.mutuals')).toBe(false);
    expect(unread(['header.nobodyReadsThis', 'badges.mutuals'])).toEqual([
      'header.nobodyReadsThis',
    ]);
  });
});
