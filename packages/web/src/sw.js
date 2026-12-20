const prefix = 'migrate-' + self.registration.scope + '-'
const cacheKey = prefix + 'BUILD_ID'
const assets = /*manifest*/ []
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(cacheKey)
      .then((cache) => cache.addAll(assets))
      .then(() => self.skipWaiting()),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith(prefix) && k !== cacheKey).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return
  // Request URLs keep their fragment, so strip it or deep links such as #help miss the cache.
  const relative = event.request.url.slice(self.registration.scope.length).split(/[?#]/)[0]
  if (relative && !assets.includes(relative)) return
  const path = relative || 'index.html'
  // The static shell is identical for all same-origin requests. Module scripts
  // send Origin on reload, unlike installation requests in some browsers.
  event.respondWith(
    caches
      .open(cacheKey)
      .then(async (cache) => (await cache.match(path, { ignoreVary: true })) ?? fetch(event.request)),
  )
})
