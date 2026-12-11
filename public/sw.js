// WARCM WhatsApp CRM — Service Worker
// Version: 1.1.0 (Web Push alerts for new inbound messages)
// Strict privacy & security rules: NO caching of auth, APIs, or sensitive CRM data.

const CACHE_VERSION = 'v1.1.0';
const STATIC_CACHE = `warcm-static-${CACHE_VERSION}`;
const OFFLINE_URL = '/offline';

// Essential static resources pre-cached on install
const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames.map((name) => {
            if (name !== STATIC_CACHE) {
              return caches.delete(name);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 1. Only process GET requests; mutation methods (POST, PUT, DELETE, etc.) always go to the network
  if (request.method !== 'GET') {
    return;
  }

  // 2. Critical security boundaries: NEVER cache API routes or external backend calls
  const isApiRequest = url.pathname.startsWith('/api/');
  const isSupabaseRequest = url.hostname.includes('supabase.co');
  const isAuthRequest =
    url.pathname.startsWith('/auth/') || url.pathname.includes('/auth/v1/');

  if (isApiRequest || isSupabaseRequest || isAuthRequest) {
    return; // Let browser handle via normal network without SW interception
  }

  // 3. Navigation requests (HTML pages): Network-first with offline fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cachedOffline = await cache.match(OFFLINE_URL);
        return (
          cachedOffline ||
          new Response('You are currently offline. Please reconnect to use WARCM.', {
            headers: { 'Content-Type': 'text/plain' },
          })
        );
      })
    );
    return;
  }

  // 4. Immutable static assets (Next.js build chunks, app icons): Cache-first with network background revalidation
  const isStaticChunk =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/landingpage/');

  if (isStaticChunk && url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(request).then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            networkResponse.type === 'basic'
          ) {
            const responseToCache = networkResponse.clone();
            caches.open(STATIC_CACHE).then((cache) => {
              cache.put(request, responseToCache);
            });
          }
          return networkResponse;
        });
      })
    );
  }
});

// ============================================================
// Web Push — new inbound WhatsApp message alerts. Payload from
// src/lib/notifications/push.ts: { title, body, conversation_id, url }
// ============================================================

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'New WhatsApp message';
  const url = data.url || '/inbox';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      // One notification per conversation — newer messages replace
      // the previous alert instead of stacking.
      tag: data.conversation_id
        ? `wacrm-conv-${data.conversation_id}`
        : 'wacrm-message',
      renotify: true,
      data: { url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target =
    (event.notification.data && event.notification.data.url) || '/inbox';
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if (new URL(client.url).origin === self.location.origin) {
            client.navigate(target);
            return client.focus();
          }
        }
        return self.clients.openWindow(target);
      })
  );
});
