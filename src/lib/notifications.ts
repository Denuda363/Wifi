import { apiRequest } from './api';

export interface NotificationPrefs {
  desktopEnabled: boolean;
  soundEnabled: boolean;
}

export interface WebPushResult {
  ok: boolean;
  subscribed: boolean;
  reason?: string;
}

const PREFS_KEY = 'netkelola_notification_prefs';

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 3500)),
    ]);
  } catch {
    return undefined;
  }
}

export async function getCurrentPushEndpoint(): Promise<string | null> {
  if (!isWebPushSupported()) return null;
  const reg = await getServiceWorkerRegistration();
  if (!reg?.pushManager) return null;
  try {
    const sub = await reg.pushManager.getSubscription();
    return sub?.endpoint ?? null;
  } catch {
    return null;
  }
}

async function registerSubscriptionWithServer(sub: PushSubscription): Promise<boolean> {
  try {
    await apiRequest<{ ok: boolean; subscribedCount: number }>('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        subscription: sub.toJSON(),
        isStandalone: isStandaloneMode(),
      }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function subscribeToWebPush(): Promise<WebPushResult> {
  if (!isWebPushSupported()) {
    return { ok: false, subscribed: false, reason: 'Perangkat/browser belum mendukung Web Push.' };
  }
  if (window.Notification.permission !== 'granted') {
    return { ok: false, subscribed: false, reason: 'Izin notifikasi perangkat belum diberikan.' };
  }
  const reg = await getServiceWorkerRegistration();
  if (!reg?.pushManager) {
    return { ok: false, subscribed: false, reason: 'Service Worker belum siap untuk Web Push.' };
  }
  try {
    const { publicKey } = await apiRequest<{ publicKey: string; supported: boolean }>(
      '/api/push/public-key'
    );
    if (!publicKey) {
      return { ok: false, subscribed: false, reason: 'Kunci Web Push server belum tersedia.' };
    }
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    const saved = await registerSubscriptionWithServer(sub);
    if (!saved) {
      return { ok: false, subscribed: false, reason: 'Gagal menyimpan langganan push ke server.' };
    }
    return { ok: true, subscribed: true };
  } catch (err: unknown) {
    return {
      ok: false,
      subscribed: false,
      reason: err instanceof Error ? err.message : 'Gagal mengaktifkan Web Push.',
    };
  }
}

export async function syncExistingWebPushSubscription(): Promise<WebPushResult> {
  if (!isWebPushSupported()) {
    return { ok: false, subscribed: false };
  }
  if (window.Notification.permission !== 'granted') {
    return { ok: false, subscribed: false };
  }
  const reg = await getServiceWorkerRegistration();
  if (!reg?.pushManager) {
    return { ok: false, subscribed: false };
  }
  try {
    const existing = await reg.pushManager.getSubscription();
    if (existing) {
      const saved = await registerSubscriptionWithServer(existing);
      return { ok: saved, subscribed: saved };
    }
    // Automatically enroll installed (standalone) apps when permission is already granted
    if (isStandaloneMode()) {
      return subscribeToWebPush();
    }
    return { ok: true, subscribed: false };
  } catch {
    return { ok: false, subscribed: false };
  }
}

export async function unlinkWebPushFromCurrentUser(): Promise<void> {
  try {
    const endpoint = await getCurrentPushEndpoint();
    if (!endpoint) return;
    await apiRequest('/api/push/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ endpoint }),
    });
  } catch {
    // Best-effort cleanup on logout
  }
}

export async function unsubscribeFromWebPush(): Promise<void> {
  if (!isWebPushSupported()) return;
  try {
    const reg = await getServiceWorkerRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) {
      await apiRequest('/api/push/unsubscribe', {
        method: 'POST',
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => null);
      await sub.unsubscribe().catch(() => null);
    }
  } catch {
    // Ignore unsubscribe errors
  }
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isIOSNonStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadOS;
  return isIOS && !isStandaloneMode();
}

export function getNotificationPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const permissionGranted =
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted';
    if (!raw) return { desktopEnabled: permissionGranted, soundEnabled: true };
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      desktopEnabled:
        parsed.desktopEnabled !== undefined ? Boolean(parsed.desktopEnabled) : permissionGranted,
      soundEnabled: parsed.soundEnabled !== false,
    };
  } catch {
    return { desktopEnabled: false, soundEnabled: true };
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    if (window.Notification.permission === 'granted') return 'granted';
    if (window.Notification.permission === 'denied') return 'denied';
    // Support both modern Promise return and older Safari callback form
    const result = await new Promise<NotificationPermission>((resolve) => {
      try {
        const maybePromise = window.Notification.requestPermission((perm) => {
          resolve(perm);
        });
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(resolve).catch(() => resolve('denied'));
        }
      } catch {
        resolve('denied');
      }
    });
    return result;
  } catch {
    return 'denied';
  }
}

export async function showBrowserNotification(
  title: string,
  body: string,
  url = '/'
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (window.Notification.permission !== 'granted') return false;

  const tag = `netkelola-${Date.now()}`;
  const icon = '/pwa-192x192.png';

  // Prefer Service Worker showNotification — REQUIRED on Android Chrome & installed mobile PWAs
  if ('serviceWorker' in navigator) {
    try {
      const reg =
        (await navigator.serviceWorker.getRegistration()) ||
        (await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 1500)),
        ]));
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon,
          badge: icon,
          tag,
          silent: false,
          data: { url },
          ...({ renotify: true, vibrate: [150, 80, 150] } as Record<string, unknown>),
        });
        return true;
      }
    } catch {
      // Fall through to window.Notification
    }
  }

  // Fallback for desktop browsers without active SW
  try {
    const notif = new window.Notification(title, {
      body,
      icon,
      badge: icon,
      tag,
      silent: false,
    });
    notif.onclick = () => {
      try {
        window.focus();
        notif.close();
      } catch {
        // ignore
      }
    };
    setTimeout(() => {
      try {
        notif.close();
      } catch {
        // ignore
      }
    }, 8000);
    return true;
  } catch {
    return false;
  }
}

let audioCtx: AudioContext | null = null;

export function playNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => null);
    }

    const now = audioCtx.currentTime;
    const notes = [
      { freq: 659.25, start: 0, dur: 0.14, gain: 0.08 }, // E5
      { freq: 880.0, start: 0.11, dur: 0.24, gain: 0.09 }, // A5
    ];

    for (const n of notes) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {
    // Audio playback may be blocked until user interacts with page
  }
}

export function updateTabBadge(unreadCount: number, brandName: string): void {
  if (typeof document === 'undefined') return;
  const cleanBrand = brandName || 'NetKelola WiFi';
  document.title =
    unreadCount > 0 ? `(${unreadCount > 99 ? '99+' : unreadCount}) ${cleanBrand}` : cleanBrand;

  // Update installed PWA app icon badge when supported (Android/Windows/macOS/iOS 16.4+)
  try {
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (unreadCount > 0 && typeof nav.setAppBadge === 'function') {
      nav.setAppBadge(unreadCount).catch(() => null);
    } else if (unreadCount === 0 && typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => null);
    }
  } catch {
    // Badging API not supported on this browser
  }
}
