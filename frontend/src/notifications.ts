export function getWebSocketUrl(params: Record<string, string>): string {
  const qs = new URLSearchParams(params).toString();
  const envBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
  if (envBase) {
    const wsBase = envBase.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
    return `${wsBase}/ws?${qs}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?${qs}`;
}

export async function registerPushWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

export function getWebPushPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestWebPushPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  await registerPushWorker();
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  return Notification.requestPermission();
}

export async function showWebPushNotification(title: string, body: string, tag?: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = (await navigator.serviceWorker.getRegistration('/sw.js')) || (await registerPushWorker());
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          tag: tag || 'plotguard-live',
          renotify: true,
        } as NotificationOptions);
        return;
      }
    }
    new Notification(title, { body, tag: tag || 'plotguard-live' });
  } catch {
    // Browser blocked notification cleanly ignored
  }
}

