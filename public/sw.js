// Minimaler Service Worker.
// Zweck: erfüllt Chromes Installierbarkeits-Kriterien (Manifest + Service
// Worker mit fetch-Handler), damit Android den "App installieren"-Banner zeigt.
// Bewusst OHNE Caching: alle Requests laufen normal ans Netzwerk, damit die
// Live-App (Supabase) nie in einer veralteten Version hängen bleibt.

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

// ---- Ladeseite beim Kaltstart ----
// Beim Öffnen der App vom Home-Bildschirm zeigt iOS Schwarz, bis der Server
// die erste Antwort schickt (2–3 s nach einer Pause). Der Worker ist dagegen
// sofort da: Er antwortet auf diesen ERSTEN Seitenaufruf mit einer winzigen
// Ladeseite (gleiches Bild wie das iOS-Startbild) und die lädt dann selbst
// die echte Seite nach. Solange die lädt, bleibt die Ladeseite stehen.
//
// Bewusst eng gefasst:
// - nur GET-Seitenaufrufe derselben Herkunft (keine Daten, keine Formulare);
// - nur wenn KEIN Fenster der App offen ist, also wirklich beim Kaltstart.
//   In der laufenden App navigiert Next.js ohnehin ohne Seitenaufruf, und
//   ein Neuladen hat immer schon ein offenes Fenster → normaler Weg;
// - nie zweimal hintereinander: der Nachlade-Aufruf der Ladeseite und alles
//   in den nächsten 10 Sekunden geht direkt ans Netz (keine Schleife möglich).
// Es wird NICHTS zwischengespeichert, Inhalte kommen immer frisch vom Server.
let lastShellAt = 0

const SHELL_HTML = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="theme-color" content="#0F8A82"><title>ClassHaven</title>
<style>html,body{margin:0;height:100%;background:#EFEAE0;color-scheme:light}
body{display:flex;align-items:center;justify-content:center}
svg{width:86px;height:86px;animation:p 1.6s ease-in-out .6s infinite}
@keyframes p{0%,100%{opacity:1}50%{opacity:.55}}</style></head><body>
<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-label="ClassHaven"><defs><linearGradient id="g" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#0F8A82"/><stop offset="1" stop-color="#3DB5AC"/></linearGradient></defs><rect width="32" height="32" rx="7" fill="url(#g)"/><path d="M9.5 14 L9.5 18.2 C9.5 18.2 12 21 16 21 C20 21 22.5 18.2 22.5 18.2 L22.5 14 Z" fill="#fff" fill-opacity="0.9"/><path d="M16 7 L28 11.8 L16 16.6 L4 11.8 Z" fill="#fff"/><path d="M16 12 L24 12.4 L24 19.5" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="20.4" r="1.3" fill="#fff"/></svg>
<script>location.replace(location.href)</script></body></html>`

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.mode !== 'navigate' || req.method !== 'GET') return
  if (new URL(req.url).origin !== self.location.origin) return
  if (Date.now() - lastShellAt < 10000) return

  event.respondWith((async () => {
    try {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (windows.length === 0 && Date.now() - lastShellAt >= 10000) {
        lastShellAt = Date.now()
        return new Response(SHELL_HTML, {
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        })
      }
    } catch {
      // Im Zweifel: normaler Weg.
    }
    return fetch(req)
  })())
})

// ---- Push-Benachrichtigungen ----
// Payload kommt von lib/push/send.ts: { title, body, url, tag }.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'ClassHaven', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag,
      data: { url: data.url || '/' },
    })
  )
})

// Tippen auf die Benachrichtigung: offenes App-Fenster nach vorne holen und
// dorthin navigieren, sonst ein neues öffnen.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const w = windows.find((c) => c.url.startsWith(self.location.origin))
      if (!w) return self.clients.openWindow(url)
      // navigate() geht nur bei Fenstern, die dieser Worker steuert;
      // sonst lieber ein neues Fenster als gar keine Reaktion.
      return w.focus().then(() => w.navigate(url)).catch(() => self.clients.openWindow(url))
    })
  )
})
