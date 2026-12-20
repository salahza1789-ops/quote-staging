/* service worker: قشرة التطبيق فقط — مفيش أي بيانات مستخدم بتتخزن
   v4: ملفات الكود (js/css) بتيجي من الشبكة الأول دايماً (no-store) والكاش للطوارئ بس،
   فالتحديث بيوصل من أول تحميل من غير ما نرفع رقم نسخة يدوي. */
const VERSION = 'bunyan-staging-shell-v5';
const SHELL = [
    './',
    './config.js',
    './bunyan-items.js',
    './bunyan-pdf.js',
    './bunyan-finance.js',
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

function isCode(url) {
    return /\.(?:js|css|json|webmanifest)$/i.test(url.pathname);
}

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

    // ملفات الكود: الشبكة الأول بتخطّي كاش المتصفح، والكاش لو مفيش نت
    if (isCode(url)) {
        event.respondWith((async () => {
            try {
                const fresh = await fetch(new Request(req, { cache: 'no-store' }));
                if (fresh && fresh.ok && fresh.type === 'basic') {
                    const cache = await caches.open(VERSION);
                    cache.put(req, fresh.clone()).catch(() => { });
                }
                return fresh;
            } catch (e) {
                const cache = await caches.open(VERSION);
                const hit = (await cache.match(req, { ignoreSearch: true })) || (await cache.match(url.pathname, { ignoreSearch: true }));
                return hit || Response.error();
            }
        })());
        return;
    }

    // صور وباقي الملفات الثابتة: قدّم اللي في الكاش فورًا وحدّثه في الخلفية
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
