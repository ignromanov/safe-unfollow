import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useEdition } from '@/hooks/useEdition';
import { getEdition, isKeyless, isLocalHostname } from '@/lib/pro/edition';

const Probe = () => createElement('i', null, useEdition());

describe('edition', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(['localhost', '127.0.0.1', '[::1]'])('treats %s as this computer', hostname => {
    expect(isLocalHostname(hostname)).toBe(true);
  });

  it.each([
    'safeunfollow.app',
    '192.168.1.5',
    '0.0.0.0',
    'localhost.example.com',
    'my-localhost',
    'fork.workers.dev',
    '',
  ])('treats %s as a server', hostname => {
    expect(isLocalHostname(hostname)).toBe(false);
  });

  it('opens everything without a checkout URL on localhost', () => {
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
    expect(window.location.hostname).toBe('localhost');
    expect(isKeyless()).toBe(true);
    expect(getEdition()).toBe('local');
  });

  it('sells Pro on localhost too once a checkout URL is set', () => {
    expect(getEdition()).toBe('sold');
  });

  // The prerendered page does not know its address, so it may not claim to be open.
  it('prerenders a keyless build as limited', () => {
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
    expect(renderToString(createElement(Probe))).toBe('<i>limited</i>');
  });
});
