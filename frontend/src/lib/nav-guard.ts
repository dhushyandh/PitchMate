import {router} from 'expo-router';

const PUSH_COOLDOWN_MS = 700;
const BACK_COOLDOWN_MS = 400;

let installed = false;
let lastPushKey = '';
let lastPushAt = 0;
let lastBackAt = 0;

function routeKey(href: unknown): string {
  if (typeof href === 'string') return href;
  try {
    return JSON.stringify(href);
  } catch {
    return String(href);
  }
}

/**
 * Prevents accidental double-taps from pushing the same screen onto the stack twice
 * or popping two screens on a rapid double back-tap.
 */
export function installNavigationGuard(): void {
  if (installed) return;
  installed = true;

  const originalPush = router.push.bind(router);
  const originalBack = router.back.bind(router);

  router.push = ((href: Parameters<typeof router.push>[0], options?: Parameters<typeof router.push>[1]) => {
    const key = routeKey(href);
    const now = Date.now();
    if (key === lastPushKey && now - lastPushAt < PUSH_COOLDOWN_MS) {
      return;
    }
    lastPushKey = key;
    lastPushAt = now;
    originalPush(href, options);
  }) as typeof router.push;

  router.back = (() => {
    const now = Date.now();
    if (now - lastBackAt < BACK_COOLDOWN_MS) {
      return;
    }
    lastBackAt = now;
    try {
      const hasWebHistory = typeof window === 'undefined' || (window.history && window.history.length > 1);
      if (hasWebHistory && router.canGoBack()) {
        originalBack();
      } else {
        router.replace('/');
      }
    } catch {
      router.replace('/');
    }
  }) as typeof router.back;
}
