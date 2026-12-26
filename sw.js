'use strict';
// Offline-Betrieb und Push. Die Fassung setzt das Programm beim Veröffentlichen ein; ändert sie sich, lädt das Handy die Webseite neu.
const FASSUNG = 'bd608600d711';
const SEITE = `seite-${FASSUNG}`;
const WOCHEN = 'wochen';
const DATEIEN = [
  './', 'index.html', 'app.css', 'app.js', 'thema.js', 'manifest.webmanifest',
  'symbole/symbol-192.png', 'symbole/symbol-512.png', 'symbole/symbol-maskierbar-512.png', 'symbole/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SEITE)
    .then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(namen => Promise.all(namen.filter(n => n.startsWith('seite-') && n !== SEITE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const adresse = new URL(e.request.url);
  if (e.request.method !== 'GET' || adresse.origin !== self.location.origin) {
    return;
  }
  e.respondWith(adresse.pathname.includes('/wochen/') ? woche(e.request) : seite(e.request));
});

// Wochen: immer erst das Netz, damit nach der Mail der neue Stand da ist; ohne Netz der zuletzt geladene.
async function woche(anfrage) {
  let antwort;
  try {
    antwort = await fetch(anfrage.url, { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
    if (antwort.ok) {
      // Erst ganz lesen: Bricht das Netz mittendrin ab, gilt der letzte vollständige Stand.
      const fertig = new Response(await antwort.blob(), { headers: { 'Content-Type': 'application/json' } });
      await lege(WOCHEN, anfrage.url, fertig);
      return fertig;
    }
  } catch {
    antwort = Response.error();
  }
  return (await suche(WOCHEN, anfrage.url)) || antwort;
}

// Seite: aus dem Speicher. Fehlt dort etwas (andere Apps unter derselben Adresse können ihn löschen), kommt es aus dem Netz wieder hinein.
async function seite(anfrage) {
  const da = await suche(SEITE, anfrage.url);
  if (da) {
    return da;
  }
  const antwort = await fetch(anfrage);
  if (antwort.ok && !antwort.redirected) {
    await lege(SEITE, anfrage.url.split(/[?#]/)[0], antwort);
  }
  return antwort;
}

async function suche(name, adresse) {
  try {
    return await (await caches.open(name)).match(adresse, { ignoreSearch: true });
  } catch {
    return undefined; // Speicher gesperrt oder kaputt: dann eben aus dem Netz.
  }
}

async function lege(name, adresse, antwort) {
  try {
    await (await caches.open(name)).put(adresse, antwort.clone());
  } catch {
    // Speicher voll: Die Antwort wird trotzdem angezeigt, sie fehlt nur ohne Netz.
  }
}

self.addEventListener('push', e => {
  let n = {};
  try {
    n = e.data ? e.data.json() : {};
  } catch {
    // Unlesbare Nachricht: allgemeiner Text, denn eine Push-Nachricht muss immer etwas anzeigen.
  }
  e.waitUntil(self.registration.showNotification(n.titel || 'NFL Couch Coach', {
    body: n.text || 'Es gibt neue Empfehlungen.',
    icon: 'symbole/symbol-192.png',
    tag: 'woche',
    renotify: true,
    lang: 'de',
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(fenster => {
    if (fenster.length > 0) {
      fenster[0].postMessage('neu-laden');
      return fenster[0].focus();
    }
    return self.clients.openWindow('./#neu');
  }));
});
