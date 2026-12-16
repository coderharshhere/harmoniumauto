// Bump for shell changes. Scope the cache name to support multiple Pages sites.
const prefix = 'harmonium:' + self.registration.scope
const cacheName = prefix + 'v2.2.0'
const shell = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'studio/grain.svg',
  'ai/accompanist.js',
  'ai/phrases.js',
  'ai/learner.js',
  'ai/model.js',
  'ai/pitch.js',
  'audio/rhythm.js',
  'audio/synth.js',
  'audio/capture.js',
  'audio/input.js',
  'audio/echo.js',
  'audio/listener.js',
  'dsp/smoother.js',
  'studio/ui.js',
  'studio/help.js',
  'studio/profile.js',
  'studio/practice.js',
  'studio/record.js',
  'studio/music.js',
]
self.oninstall = (e) => e.waitUntil(caches.open(cacheName).then((c) => c.addAll(shell)))
self.onactivate = (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith(prefix) && k !== cacheName) await caches.delete(k)
      await self.clients.claim()
    })(),
  )
self.onfetch = (e) => {
  const { request: r } = e
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return
  const path = r.url.slice(self.registration.scope.length)
  if (!shell.includes(path || './') && !/^audio\/samples\/[a-z]+\.wav$/.test(path)) return
  e.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      const hit = await cache.match(r)
      if (hit) return hit
      const response = await fetch(r)
      if (response.ok && response.status === 200) await cache.put(r, response.clone())
      return response
    })(),
  )
}
