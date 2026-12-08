import type { Book } from '../types';
const DB = 'pocket-library';
const STORE = 'books';
let connection: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 3);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: 'id' });
      const cache = request.result.objectStoreNames.contains('episode-cache') ? request.transaction!.objectStore('episode-cache') : request.result.createObjectStore('episode-cache', { keyPath: 'url' });
      if (!cache.indexNames.contains('savedAt')) cache.createIndex('savedAt', 'savedAt');
    };
    request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); connection = undefined; }; resolve(request.result); };
    request.onerror = () => { connection = undefined; reject(request.error); };
    request.onblocked = () => { connection = undefined; reject(new Error('storage-blocked')); };
  });
  return connection;
}
async function transact<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>, storeName = STORE): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = operation(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error || request.error || new Error('storage-aborted'));
    tx.onerror = () => reject(tx.error || request.error);
  });
}
export const listBooks = async (): Promise<Book[]> => (await transact('readonly', store => store.getAll())).sort((a: Book, b: Book) => b.updatedAt.localeCompare(a.updatedAt));
export const saveBook = (book: Book) => transact('readwrite', store => store.put(book));
export const deleteBook = (id: string) => transact('readwrite', store => store.delete(id));

export interface CachedEpisode { url: string; title: string; content: string; savedAt: number }
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
export const episodeCache = {
  async get(url: string): Promise<CachedEpisode | undefined> {
    const result = await transact<CachedEpisode | undefined>('readonly', store => store.get(url), 'episode-cache');
    return result && Date.now() - result.savedAt < CACHE_TTL ? result : undefined;
  },
  async put(episode: CachedEpisode): Promise<void> {
    await transact('readwrite', store => store.put(episode), 'episode-cache');
    // Prune by indexed keys, without reading every cached novel body into memory.
    let excess = await transact('readonly', store => store.count(), 'episode-cache') - 2000;
    if (excess <= 0) return;
    const db = await database();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('episode-cache', 'readwrite');
      const cursor = tx.objectStore('episode-cache').index('savedAt').openCursor();
      cursor.onsuccess = () => { const item = cursor.result; if (item && excess-- > 0) { item.delete(); item.continue(); } };
      tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); tx.onerror = () => reject(tx.error);
    });
  },
};
