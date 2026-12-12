// =============================================================================
// Service worker : permet d'installer le site sur le téléphone et de le
// consulter hors ligne (dernières données chargées).
// Quand vous modifiez le site, augmentez VERSION pour forcer la mise à jour.
// =============================================================================
const VERSION = 'nadal-v1';

// Fichiers de base, gardés en cache dès l'installation.
const FICHIERS = [
  './', 'index.html', 'css/style.css',
  'js/config.js', 'js/format.js', 'js/app.js', 'js/graphique.js', 'js/releves.js',
  'js/vendor/chart.umd.min.js', 'js/vendor/supabase.js',
  'coefficients.json', 'data/cours.json', 'manifest.webmanifest',
  'icons/icone.svg', 'icons/icone-192.png', 'icons/icone-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Stratégie « réseau d'abord, cache en secours » pour nos propres fichiers :
// on a toujours les cours les plus récents quand il y a du réseau, et la
// dernière version connue sinon. Les appels à Supabase ne sont jamais mis en cache.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((reponse) => {
        if (reponse.ok) {
          const copie = reponse.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copie));
        }
        return reponse;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
