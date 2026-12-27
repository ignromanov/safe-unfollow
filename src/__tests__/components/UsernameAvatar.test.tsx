import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UsernameAvatar } from '@/components/UsernameAvatar';

const sample = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/sample-data.json'), 'utf8')
) as { accounts: { username: string }[] };

describe('UsernameAvatar', () => {
  it('should be hidden from screen readers: the name is written beside it', () => {
    const { container } = render(<UsernameAvatar username="julia_fitness" />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('should put nothing of the username into the markup', () => {
    const html = renderToStaticMarkup(<UsernameAvatar username={'"><script>zqx</script>'} />);
    expect(html).toContain('<svg');
    expect(html).not.toMatch(/zqx|script/i);
  });

  it('should draw one figure for one name and another for another', () => {
    const draw = (username: string) => renderToStaticMarkup(<UsernameAvatar username={username} />);
    expect(draw('julia_fitness')).toBe(draw('julia_fitness'));
    expect(draw('julia_fitness')).not.toBe(draw('justemmaa99'));
  });

  it('should draw a head and shoulders twice, the light behind the figure', () => {
    const { container } = render(<UsernameAvatar username="julia_fitness" />);
    const [light, figure] = container.querySelectorAll('.avatar-light, .avatar-figure');
    expect(light).toHaveClass('avatar-light');
    expect(light?.querySelectorAll('path')).toHaveLength(2);
    expect(figure?.innerHTML).toBe(light?.innerHTML);
  });

  it('should give nobody a face: every figure is one colour', () => {
    for (const { username } of sample.accounts) {
      const html = renderToStaticMarkup(<UsernameAvatar username={username} />);
      expect(html.match(/<path /g)).toHaveLength(4);
      expect(html).not.toMatch(/undefined|NaN|<path[^>]*(class|fill)=/);
    }
  });

  it('should need no ids, which a list of many figures would repeat', () => {
    expect(renderToStaticMarkup(<UsernameAvatar username="julia_fitness" />)).not.toContain(' id=');
  });
});
