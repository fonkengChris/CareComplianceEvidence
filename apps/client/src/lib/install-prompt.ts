import { useSyncExternalStore } from 'react';

/**
 * Chrome's `beforeinstallprompt` event (Chromium-only, not in lib.dom). It fires once a page
 * meets the install criteria, and `prompt()` opens the native install dialog.
 */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/**
 * Holds Chrome's install prompt so an in-app "Install app" button can show it later. The event
 * can fire before any React tree mounts (for example on the login page), so main.tsx calls
 * `listenForInstallPrompt()` at startup instead of a component subscribing on mount.
 *
 * Browsers that never fire the event (iOS/Safari, Firefox, Android devices without Google Play
 * services) simply never show the button. They're no worse off than before.
 */
let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function set(next: BeforeInstallPromptEvent | null) {
  deferred = next;
  for (const l of listeners) l();
}

let listening = false;
export function listenForInstallPrompt(): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('beforeinstallprompt', (e) => {
    // Swap Chrome's own mini-infobar for our button. The ⋮ menu install entry still works.
    e.preventDefault();
    set(e as BeforeInstallPromptEvent);
  });
  // Installed by any route (our button or Chrome's menu): the button has nothing left to do.
  window.addEventListener('appinstalled', () => set(null));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True while the browser says the app can be installed. `install()` opens the dialog. */
export function useInstallPrompt(): { canInstall: boolean; install: () => Promise<void> } {
  const prompt = useSyncExternalStore(
    subscribe,
    () => deferred,
    () => null,
  );
  return {
    canInstall: prompt !== null,
    install: async () => {
      if (!deferred) return;
      const event = deferred;
      // A prompt can only be shown once, so drop it whatever the user picks. Chrome fires a
      // fresh beforeinstallprompt later if they dismissed it.
      set(null);
      await event.prompt();
    },
  };
}

/** Test hook: put a fake prompt in the store (or clear it). */
export function __setInstallPromptForTests(event: BeforeInstallPromptEvent | null): void {
  set(event);
}
