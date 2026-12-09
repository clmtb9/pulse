import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute, PrecacheEntry } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';

interface SwPushData {
  json: () => unknown;
  text: () => string;
}

interface SwPushEvent extends Event {
  data?: SwPushData | null;
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SwNotificationEvent extends Event {
  notification: {
    close: () => void;
    data?: { url?: string };
  };
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SwWindowClient {
  url: string;
  focus: () => Promise<SwWindowClient>;
}

interface SwScope {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
  skipWaiting: () => Promise<void>;
  registration: ServiceWorkerRegistration;
  clients: {
    matchAll: (options?: {
      type?: 'window';
      includeUncontrolled?: boolean;
    }) => Promise<SwWindowClient[]>;
    openWindow: (url: string) => Promise<SwWindowClient | null>;
  };
  addEventListener: {
    (type: 'push', listener: (event: SwPushEvent) => void): void;
    (type: 'notificationclick', listener: (event: SwNotificationEvent) => void): void;
  };
}

declare const self: Window &
  typeof globalThis & {
    __WB_MANIFEST: Array<PrecacheEntry | string>;
  };

const sw = self as unknown as SwScope;

sw.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

registerRoute(
  ({ url }) => /^https:\/\/api\.binance\.com\/api\/v3\//i.test(url.href),
  new NetworkFirst({
    cacheName: 'pulse-market-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 30,
        maxAgeSeconds: 120
      })
    ]
  })
);

function resolveScopeUrl(rawPath?: string): string {
  const scope = sw.registration.scope || '/';
  const baseScope = scope.endsWith('/') ? scope : `${scope}/`;
  if (!rawPath) return baseScope;
  try {
    return new URL(rawPath, baseScope).href;
  } catch {
    return baseScope;
  }
}

sw.addEventListener('push', (event: SwPushEvent) => {
  let title = 'Pulse · Alerte marché';
  let body = 'Nouveau signal détecté sur votre veille.';
  let tag = 'pulse-web-push';
  let targetUrl = resolveScopeUrl();

  if (event.data) {
    try {
      const parsed = event.data.json() as {
        title?: string;
        body?: string;
        tag?: string;
        url?: string;
      };
      if (parsed && typeof parsed === 'object') {
        if (parsed.title) title = String(parsed.title);
        if (parsed.body) body = String(parsed.body);
        if (parsed.tag) tag = String(parsed.tag);
        if (parsed.url) targetUrl = resolveScopeUrl(String(parsed.url));
      }
    } catch {
      const txt = event.data.text();
      if (txt) body = txt;
    }
  }

  const icon = resolveScopeUrl('icons/icon-192.svg');

  event.waitUntil(
    sw.registration.showNotification(title, {
      body,
      icon,
      badge: icon,
      tag,
      data: { url: targetUrl }
    })
  );
});

sw.addEventListener('notificationclick', (event: SwNotificationEvent) => {
  event.notification.close();
  const scope = resolveScopeUrl();
  const targetUrl = resolveScopeUrl(event.notification.data?.url);

  event.waitUntil(
    sw.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(scope)) {
            return client.focus();
          }
        }
        return sw.clients.openWindow(targetUrl);
      })
  );
});
