import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createI18nMock } from '@/__tests__/utils/mockI18n';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';
import type { Edition } from '@/lib/pro/edition';
import commonEN from '@/locales/en/common.json';
import resultsEN from '@/locales/en/results.json';

vi.mock('react-i18next', () => createI18nMock({ ...resultsEN, ...commonEN }));

/** A build with no keys, opened on this computer (`local`) or anywhere else (`limited`). */
const build = vi.hoisted(() => ({ edition: 'local' as Edition }));
vi.mock('@/lib/pro/edition', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/pro/edition')>()),
  getEdition: () => build.edition,
}));
vi.mock('@/hooks/useExportWorker', () => ({ useExportWorker: () => ({ buildExport: vi.fn() }) }));

import { FreeQuotaReachedCard } from '@/components/cleanup/CleanupQueueStates';
import { CleanupReturnSheet } from '@/components/cleanup/CleanupReturnSheet';
import { ResultsExportControls } from '@/components/export/ResultsExportControls';
import { FeedbackPrompt } from '@/components/FeedbackPrompt';
import { ProFlows } from '@/components/pro/ProFlows';
import { ProHeaderButton } from '@/components/pro/ProHeaderButton';

const S = commonEN.selfBuild;
const D = resultsEN.export.dialog;
const Q = resultsEN.cleanup.quotaReached;

const spentQuota: DailyQuotaSnapshot = {
  usedToday: 10,
  freeLimit: 10,
  recommendedPace: 40,
  freeRemaining: 0,
  proExtraCount: 30,
  isPro: false,
  isYoungAccount: false,
  isFreeQuotaReached: true,
  isAtOrAbovePace: false,
};

const exportControls = (
  <ResultsExportControls
    fileHash="h"
    indices={null}
    totalCount={500}
    filters={[]}
    searchApplied={false}
    listState="settled"
  />
);

const fullVersionLink = () => screen.getByRole('link', { name: new RegExp(S.fullVersion) });

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
  build.edition = 'local';
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('an own build on localhost', () => {
  it('wears the own-build chip in the header instead of Pro', () => {
    render(<ProHeaderButton />);
    expect(screen.getByRole('button', { name: S.chip })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: commonEN.pro.header.button })).toBeNull();
  });

  it('prerenders no chip: the page does not know its address yet', () => {
    expect(renderToString(<ProHeaderButton />)).toBe('');
  });

  it('explains itself instead of selling Pro', () => {
    render(<ProFlows request={{ kind: 'status' }} onDone={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: S.title })).toBeInTheDocument();
    expect(screen.getByText(S.body)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: new RegExp(S.officialSite) })).toHaveAttribute(
      'href',
      'https://safeunfollow.app'
    );
  });

  it('exports the whole file', async () => {
    render(exportControls);
    await userEvent.setup().click(screen.getByRole('button', { name: resultsEN.export.trigger }));
    expect(await screen.findByRole('button', { name: D.download })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: D.upgrade })).toBeNull();
    expect(screen.queryByText(resultsEN.export.scope.pro)).toBeNull();
  });
});

describe('a build without keys at any other address', () => {
  beforeEach(() => {
    build.edition = 'limited';
  });

  it('has no chip in the header', () => {
    const { container } = render(<ProHeaderButton />);
    expect(container).toBeEmptyDOMElement();
  });

  it('exports the free sample and links to the full version instead of selling', async () => {
    render(exportControls);
    await userEvent.setup().click(screen.getByRole('button', { name: resultsEN.export.trigger }));
    expect(
      await screen.findByRole('button', { name: D.downloadSample.replace('{{rows}}', '10') })
    ).toBeInTheDocument();
    expect(fullVersionLink()).toHaveAttribute('href', 'https://safeunfollow.app');
    expect(screen.queryByRole('button', { name: D.upgrade })).toBeNull();
  });

  it('ends the daily limit with the full version and tomorrow, not with a purchase', () => {
    render(
      <FreeQuotaReachedCard quota={spentQuota} onUpgrade={vi.fn()} onStopForToday={vi.fn()} />
    );
    expect(fullVersionLink()).toBeInTheDocument();
    expect(screen.getByText(S.limitedBody)).toBeInTheDocument();
    expect(screen.queryByText(Q.body)).toBeNull();
    expect(screen.queryByRole('button', { name: Q.continueToday })).toBeNull();
    expect(screen.getByRole('button', { name: Q.comeBackTomorrow })).toBeInTheDocument();
  });

  it('offers no purchase in the return question either', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'a', source: 'queue', relation: 'following' } as never}
        quota={spentQuota}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
      />
    );
    expect(fullVersionLink()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: Q.continueToday })).toBeNull();
  });

  // A locked answer still asks for Pro: the one place every request ends must not sell.
  it('answers any request for Pro with the explanation', () => {
    render(<ProFlows request={{ kind: 'sheet', source: 'quota' }} onDone={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: S.limitedTitle })).toBeInTheDocument();
    expect(screen.getByText(S.limitedBody)).toBeInTheDocument();
  });
});

it('keeps the feedback form out of a build without keys: it is ours', () => {
  const { container } = render(<FeedbackPrompt />);
  expect(container).toBeEmptyDOMElement();
});
