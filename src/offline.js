self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('kaise-kiya-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || !files.includes(url.pathname)) return
  const cached = () => caches.match(url.pathname, { cacheName })
  if (url.pathname === '/') {
    event.respondWith(fetch(request).then(async response =>
      response.status >= 500 ? await cached() || response : response, cached))
  } else {
    event.respondWith(cached().then(hit => hit || fetch(request)))
  }
})
