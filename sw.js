/**
 * Keeps the whole game on the device, so that it also opens without the internet.
 * With a connection the page always comes from the website first: nobody is stuck on an old version.
 * The two lines below are filled in by tools/offline.ts when the game is built.
 */
const VERSION = "603f99b2fb09";
const FILES = ["app.en.webmanifest","app.ja.webmanifest","app.ko.webmanifest","assets/gothic-a1-500-1f9Y0GI4.woff2","assets/gothic-a1-700-DhFTSmiX.woff2","assets/gothic-a1-800-DDK64pz3.woff2","assets/index-CcjF-ml4.css","assets/index-_N_qu_vs.js","assets/jua-BionOTkO.woff2","assets/main-BjMgB_ZL.js","assets/mochiy-pop-9yzvG8QI.woff2","assets/mplus-rounded-500-CEt_KE2P.woff2","assets/mplus-rounded-700-ANZyvoTM.woff2","assets/mplus-rounded-800-COqHcc4B.woff2","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png"];

const PREFIX = 'wg3d-';
const CACHE = PREFIX + VERSION;
/** Milliseconds to wait for the website before the page on the device is opened instead. */
const PATIENCE = 4000;
const PAGE = new URL('./', self.registration.scope).href;
const KNOWN = new Set(FILES.map((f) => new URL(f, PAGE).href));

/** Everything or nothing: a page without its script would be worse than none. */
async function keep() {
  const cache = await caches.open(CACHE);
  const get = async (url, fresh) => {
    const answer = await fetch(new Request(url, { cache: fresh ? 'no-cache' : 'default' }));
    if (!answer.ok) throw new Error(`${answer.status} ${url}`);
    return answer;
  };
  const page = await get(PAGE, true);
  const html = await page.clone().text();
  // The website may have changed between this file and the page
  if (!FILES.filter((f) => /^assets\/index-.*\.(js|css)$/.test(f)).every((f) => html.includes(f))) throw new Error('page and files do not belong together');
  await Promise.all([...KNOWN].map(async (url) => cache.put(url, await get(url, !url.includes('/assets/')))));
  await cache.put(PAGE, page);
}

/** The version before stays as well, for a page that is still open and may ask for one more font. */
async function tidy() {
  const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
  await Promise.all(old.slice(0, -1).map((name) => caches.delete(name)));
}

async function openPage(request) {
  const kept = await (await caches.open(CACHE)).match(PAGE);
  const online = fetch(request, { cache: 'no-cache' });
  if (!kept) return online;
  const late = new Promise((done) => setTimeout(() => done(null), PATIENCE));
  const answer = await Promise.race([online.catch(() => null), late]);
  return answer?.ok ? answer : kept;
}

self.addEventListener('install', (e) => e.waitUntil(keep().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(tidy().then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = request.url.replace(/[?#].*$/, '');
  if (request.mode === 'navigate') {
    if (url === PAGE || url === `${PAGE}index.html`) e.respondWith(openPage(request));
  } else if (KNOWN.has(url)) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(url)).then((hit) => hit ?? fetch(request)));
  } else if (url.startsWith(`${PAGE}assets/`)) {
    e.respondWith(caches.match(url).then((hit) => hit ?? fetch(request)));
  }
});
