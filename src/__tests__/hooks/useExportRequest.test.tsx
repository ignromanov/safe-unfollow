import { act, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useExportRequest } from '@/hooks/useExportRequest';
import { analytics } from '@/lib/analytics';
import {
  REQUESTED_CLASS,
  forgetRequest,
  hasRequest,
  rememberRequest,
  wasAsked,
} from '@/lib/export-request';

vi.mock('@/lib/analytics', () => ({ analytics: { guideRequested: vi.fn() } }));

const mount = () => renderHook(() => useExportRequest());

describe('useExportRequest', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    document.documentElement.classList.remove(REQUESTED_CLASS);
  });

  it('starts silent', () => {
    expect(mount().result.current).toMatchObject({ isAsking: false, block: 'none' });
  });

  it('asks again after the tab was discarded', () => {
    const first = mount();
    act(() => first.result.current.ask());
    expect(first.result.current.isAsking).toBe(true);
    first.unmount();
    expect(mount().result.current.isAsking).toBe(true);
  });

  it('stops asking once dismissed', () => {
    const first = mount();
    act(() => first.result.current.ask());
    act(() => first.result.current.dismissQuestion());
    expect(first.result.current.isAsking).toBe(false);
    first.unmount();
    expect(mount().result.current).toMatchObject({ isAsking: false, block: 'none' });
  });

  it('leaves a shown block alone when the question is dismissed', () => {
    const { result } = mount();
    act(() => result.current.confirm('guide'));
    act(() => result.current.ask());
    act(() => result.current.dismissQuestion());
    expect(result.current.block).toBe('waiting');
    expect(hasRequest()).toBe(true);
  });

  it('starts the record on confirmation and sends one event', () => {
    const { result } = mount();
    act(() => result.current.ask());
    act(() => result.current.confirm('question'));
    expect(result.current).toMatchObject({ isAsking: false, block: 'waiting' });
    expect(hasRequest()).toBe(true);
    expect(wasAsked()).toBe(false);
    expect(analytics.guideRequested).toHaveBeenCalledExactlyOnceWith('question');
  });

  it('greets a returner', () => {
    rememberRequest();
    expect(mount().result.current.block).toBe('returned');
  });

  it('shows the block for ?step=8 without starting a record', () => {
    const { result } = mount();
    act(() => result.current.showWaiting());
    expect(result.current.block).toBe('waiting');
    expect(hasRequest()).toBe(false);
    expect(analytics.guideRequested).not.toHaveBeenCalled();
  });

  it('returns to no block when the record is forgotten elsewhere', () => {
    rememberRequest();
    const { result } = mount();
    act(() => forgetRequest());
    expect(result.current.block).toBe('none');
    expect(hasRequest()).toBe(false);
  });

  describe('the mark on <html> that the panel CSS reads', () => {
    const marked = () => document.documentElement.classList.contains(REQUESTED_CLASS);

    it('has not read storage in the prerendered pass', () => {
      let seen: boolean | undefined;
      function Probe() {
        seen = useExportRequest().isResolved;
        return null;
      }
      renderToString(<Probe />);
      expect(seen).toBe(false);
    });

    it('has read storage once mounted', () => {
      expect(mount().result.current.isResolved).toBe(true);
    });

    it('keeps the mark the head script set for a returner', () => {
      rememberRequest();
      document.documentElement.classList.add(REQUESTED_CLASS);
      mount();
      expect(marked()).toBe(true);
    });

    it('drops a mark that storage does not back', () => {
      document.documentElement.classList.add(REQUESTED_CLASS);
      mount();
      expect(marked()).toBe(false);
    });

    it('marks <html> when the block appears in this visit and clears it when forgotten', () => {
      const { result } = mount();
      expect(marked()).toBe(false);
      act(() => result.current.confirm('guide'));
      expect(marked()).toBe(true);
      act(() => forgetRequest());
      expect(marked()).toBe(false);
    });

    it('marks <html> for an old ?step=8 link too', () => {
      const { result } = mount();
      act(() => result.current.showWaiting());
      expect(marked()).toBe(true);
    });
  });
});
