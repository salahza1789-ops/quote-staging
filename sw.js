/* service worker: قشرة التطبيق فقط — مفيش أي بيانات مستخدم بتتخزن */
const VERSION = 'bunyan-staging-shell-v2';
const SHELL = [
    './',
    './config.js',
    './index.html',
    './supabase.js',
    './manifest.webmanifest',
    './icon-192.png',
    './icon-192-mark.png',
    './icon-512.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(VERSION);
        await Promise.all(SHELL.map(async (url) => {
            try { await cache.add(new Request(url, { cache: 'reload' })); } catch (e) { /* ملف مش موجود؟ كمّل */ }
        }));
        self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    // أي طلب للسيرفر (Supabase) أو أي دومين تاني: سيبها للشبكة ومتخزنهاش
    if (url.origin !== self.location.origin) return;

    // صفحات: الشبكة الأول (عشان التحديثات تظهر)، والكاش لو مفيش نت
    if (req.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const fresh = await fetch(req);
                const cache = await caches.open(VERSION);
                cache.put('./config.js',
    './index.html', fresh.clone()).catch(() => { });
                return fresh;
            } catch (e) {
                const cache = await caches.open(VERSION);
                return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
            }
        })());
        return;
    }

    // ملفات ثابتة: الكاش الأول
    event.respondWith((async () => {
        const cache = await caches.open(VERSION);
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        try {
            const res = await fetch(req);
            if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => { });
            return res;
        } catch (e) {
            return Response.error();
        }
    })());
});
