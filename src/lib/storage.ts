import type { Book } from '../types';
const DB = 'pocket-library';
const STORE = 'books';
let connection: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); connection = undefined; }; resolve(request.result); };
    request.onerror = () => { connection = undefined; reject(request.error); };
    request.onblocked = () => { connection = undefined; reject(new Error('storage-blocked')); };
  });
  return connection;
}
async function transact<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = operation(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error || request.error || new Error('storage-aborted'));
    tx.onerror = () => reject(tx.error || request.error);
  });
}
export const listBooks = async (): Promise<Book[]> => (await transact('readonly', store => store.getAll())).sort((a: Book, b: Book) => b.updatedAt.localeCompare(a.updatedAt));
export const saveBook = (book: Book) => transact('readwrite', store => store.put(book));
export const deleteBook = (id: string) => transact('readwrite', store => store.delete(id));
