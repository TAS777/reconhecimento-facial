// Guarda o app e os modelos no aparelho para abrir rápido e funcionar offline (versão web).
// Ao alterar arquivos do app, aumente a versão para forçar a atualização do cache.
const CACHE = 'acesso-v6'
const MODELS = './assets/lib/face-api/models/'

const PRECACHE = [
    './',
    './index.html',
    './manifest.webmanifest',
    './assets/css/index.css',
    ...[
        'index', 'storage', 'secure-store', 'people', 'attendance', 'audit', 'liveness', 'share', 'crypto',
        'admin', 'admin-ui', 'backup', 'backup-ui', 'native', 'ui', 'benchmark', 'benchmark-ui', 'sface', 'align',
    ].map(name => `./assets/js/${name}.js`),
    './assets/lib/face-api/face-api.min.js',
    './assets/icons/icon-192.png',
    './assets/icons/icon-512.png',
    ...[
        'tiny_face_detector_model',
        'face_landmark_68_model',
    ].flatMap(m => [`${MODELS}${m}-weights_manifest.json`, `${MODELS}${m}-shard1.bin`]),
    `${MODELS}face_recognition_model-weights_manifest.json`,
    `${MODELS}face_recognition_model-shard1.bin`,
    `${MODELS}face_recognition_model-shard2.bin`,
]

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)))
    self.skipWaiting()
})

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    )
})

// Cache primeiro; o que não estiver no cache vem da rede e é guardado
self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return
    event.respondWith(
        caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
            if (response.ok && new URL(event.request.url).origin === location.origin) {
                const copy = response.clone()
                caches.open(CACHE).then(cache => cache.put(event.request, copy))
            }
            return response
        }))
    )
})
