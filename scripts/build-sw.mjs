import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

async function walk(dir) {
  const result = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...await walk(full));
    else if (entry.name !== 'sw.js') result.push(full);
  }
  return result;
}
const files = (await walk('dist')).sort();
const hash = createHash('sha256');
for (const file of files) hash.update(await readFile(file));
const version = hash.digest('hex').slice(0, 12);
const urls = files.map(file => file.replace(/^dist\//, ''));
await writeFile('dist/sw.js', `
const SCOPE = self.registration.scope;
const PREFIX = 'pocket-library:' + SCOPE + ':';
const CACHE = PREFIX + '${version}';
const FILES = ${JSON.stringify(urls)}.map(p => new URL(p, SCOPE).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate' && request.url.startsWith(SCOPE)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(new URL('index.html', SCOPE).href)).then(cached => cached || fetch(request)));
  } else if (FILES.includes(request.url)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(request)).then(cached => cached || fetch(request)));
  }
});
`);
console.log(`Service worker: ${files.length} files, version ${version}`);
