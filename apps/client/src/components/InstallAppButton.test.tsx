import { afterEach, describe, expect, mock, test } from 'bun:test';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { __setInstallPromptForTests, type BeforeInstallPromptEvent } from '../lib/install-prompt';
import InstallAppButton from './InstallAppButton';

function fakePrompt() {
  const prompt = mock(() => Promise.resolve());
  const event = {
    prompt,
    userChoice: Promise.resolve({ outcome: 'accepted' as const, platform: 'web' }),
  } as unknown as BeforeInstallPromptEvent;
  return { event, prompt };
}

afterEach(() => {
  act(() => __setInstallPromptForTests(null));
  cleanup();
});

describe('InstallAppButton', () => {
  test('renders nothing until the browser offers installation', () => {
    render(<InstallAppButton />);
    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();
  });

  test('appears when the install prompt arrives and opens it once on click', async () => {
    const { event, prompt } = fakePrompt();
    render(<InstallAppButton />);
    act(() => __setInstallPromptForTests(event));

    const button = screen.getByRole('button', { name: 'Install app' });
    await act(async () => {
      fireEvent.click(button);
    });

    expect(prompt).toHaveBeenCalledTimes(1);
    // A prompt can only be used once, so the button goes away.
    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();
  });
});
