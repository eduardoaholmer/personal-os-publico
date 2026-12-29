// Avisos: entra no service worker do app (workbox.importScripts em vite.config.ts).
/* global self, clients */

self.addEventListener('push', (event) => {
  let message = {}
  try {
    message = event.data.json()
  } catch {
    // Mensagem ilegível: o navegador exige mostrar algo mesmo assim.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Personal OS', {
      body: message.body || 'Você tem um lembrete.',
      // O mesmo item troca o aviso anterior em vez de empilhar.
      tag: message.tag,
      // Trocar também toca: sem isto, o segundo lembrete chegaria em silêncio.
      renotify: Boolean(message.tag),
      icon: '/icons/icon-192.png',
      lang: 'pt-BR',
      data: { url: message.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url || '/'
  event.waitUntil(
    (async () => {
      const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((client) => client.visibilityState === 'visible') || windows[0]
      if (!open) return clients.openWindow(url)
      // Navega por dentro do app, sem recarregar: uma edição aberta não se perde.
      open.postMessage({ type: 'abrir', url })
      return open.focus()
    })(),
  )
})
