import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect } from './fixtures';

export const LANGUAGES = ['en', 'ar', 'id'] as const;
export type Language = (typeof LANGUAGES)[number];

export const prefixOf = (lang: Language): string => (lang === 'en' ? '' : `/${lang}`);

/** The string the site shows, read from the same locale file the build uses. */
export function text(lang: Language, namespace: 'common' | 'results' | 'upload', key: string) {
  const file = new URL(`../src/locales/${lang}/${namespace}.json`, import.meta.url);
  let node: unknown = JSON.parse(readFileSync(file, 'utf-8'));
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  if (typeof node !== 'string') throw new Error(`No ${lang}/${namespace}.json string at ${key}`);
  return node;
}

const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function themeButton(page: Page, lang: Language) {
  const names = ['system', 'light', 'dark'].map(mode =>
    escape(text(lang, 'common', `theme.${mode}`))
  );
  return page.getByRole('button', { name: new RegExp(`^(${names.join('|')})$`) });
}

/**
 * Waits until React has attached to the upload input: the page is prerendered, and a file
 * set before that is silently dropped. Reads React's own marker, as no visible change marks it.
 */
export async function waitForUploadInput(page: Page, lang: Language) {
  const input = page.getByLabel(text(lang, 'upload', 'zone.ariaLabel'), { exact: true });
  await expect
    .poll(() => input.evaluate(node => Object.keys(node).some(k => k.startsWith('__reactProps'))))
    .toBe(true);
  return input;
}

/** The handles in the account list on screen, sorted. */
export async function listedAccounts(page: Page): Promise<string[]> {
  const rows = await page.getByRole('feed').getByRole('article').allTextContents();
  return rows.map(row => /@(fx_(?:mutual|ghost|fan)_\d)/.exec(row)?.[1] ?? row).sort();
}

/** A list in the rail (phone) or the sidebar (desktop), by its name and count. */
export function listButton(page: Page, lang: Language, badge: string, count: number) {
  const name = text(lang, 'results', `badges.${badge}`);
  const spoken = count.toLocaleString(lang);
  return page.getByRole('button', { name: `${name}, ${spoken}`, exact: true });
}

/**
 * Presses the theme button until the choice is stored: only React's click handler stores it.
 * A press before hydration is lost, so it is repeated; a dead page never stores anything.
 */
export async function expectPressAnswered(page: Page, lang: Language, visit: string) {
  const stored = () => page.evaluate(() => localStorage.getItem('theme'));
  const before = await stored();
  await expect(async () => {
    await themeButton(page, lang).click();
    expect(await stored(), visit).not.toBe(before);
  }).toPass({ timeout: 10_000, intervals: [200, 500, 1000] });
}
