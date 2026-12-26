import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initRealI18n } from '@tests/utils/real-i18n';
import { AskAfterProfileSwitch } from '@/components/results/AskAfterProfileSwitch';

vi.unmock('react-i18next');

const toggle = () =>
  screen.getByRole('switch', { name: 'Ask what I did after opening a profile from the list' });

describe('AskAfterProfileSwitch', () => {
  beforeAll(initRealI18n);

  it('shows the question as on and turns it off', () => {
    const onChange = vi.fn();
    render(<AskAfterProfileSwitch on onChange={onChange} />);

    expect(toggle()).toBeChecked();
    expect(screen.queryByText('Off until tomorrow')).toBeNull();
    fireEvent.click(toggle());

    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('says how long it stays off', () => {
    render(<AskAfterProfileSwitch on={false} onChange={vi.fn()} />);

    expect(toggle()).not.toBeChecked();
    expect(screen.getByText('Off until tomorrow')).toBeInTheDocument();
  });
});
