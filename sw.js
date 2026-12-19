/* service worker: قشرة التطبيق فقط — مفيش أي بيانات مستخدم بتتخزن
   v3: التحديثات بتوصل لوحدها — الملفات الثابتة بتتقدم من الكاش وبتتحدّث في الخلفية،
   وأي تغيير في قشرة التطبيق بيرفع رقم النسخة فبيمسح الكاش القديم. */
const VERSION = 'bunyan-staging-shell-v3';
const SHELL = [
    './',
    './config.js',
    './bunyan-items.js',
    './bunyan-pdf.js',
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
                cache.put('./index.html', fresh.clone()).catch(() => { });
                return fresh;
            } catch (e) {
                const cache = await caches.open(VERSION);
                return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
            }
        })());
        return;
    }

    // ملفات ثابتة: قدّم اللي في الكاش فورًا وحدّثه في الخلفية (stale-while-revalidate)
    event.respondWith((async () => {
        const cache = await caches.open(VERSION);
        const hit = await cache.match(req, { ignoreSearch: true });
        const network = fetch(req).then((res) => {
            if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => { });
            return res;
        }).catch(() => null);
        if (hit) return hit;
        const res = await network;
        return res || Response.error();
    })());
});
