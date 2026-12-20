import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useExportRequest } from '@/hooks/useExportRequest';
import { analytics } from '@/lib/analytics';
import { hasRequest, rememberRequest, wasAsked } from '@/lib/export-request';

vi.mock('@/lib/analytics', () => ({ analytics: { guideRequested: vi.fn() } }));

const mount = () => renderHook(() => useExportRequest());

describe('useExportRequest', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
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

  it('forgets everything on hide', () => {
    rememberRequest();
    const { result } = mount();
    act(() => result.current.hide());
    expect(result.current.block).toBe('none');
    expect(hasRequest()).toBe(false);
  });
});
