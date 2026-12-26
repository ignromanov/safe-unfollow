import { render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UsernameAvatar } from '@/components/UsernameAvatar';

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

  it('should hang a dog’s ears over the head and grow other tops from behind it', () => {
    const order = (username: string) => {
      const { container } = render(<UsernameAvatar username={username} />);
      const parts = [...container.querySelectorAll('.avatar-body > *')];
      const body = parts.findIndex(part => part.tagName === 'path');
      const top = parts.findIndex(part => part.getAttribute('transform')?.includes('scale('));
      return { body, top };
    };
    const dog = order('john_fashion3');
    expect(dog.top).toBeGreaterThan(dog.body);
    const mouse = order('mattcoffee_co');
    expect(mouse.top).toBe(0);
    expect(mouse.body).toBe(1);
  });
});
