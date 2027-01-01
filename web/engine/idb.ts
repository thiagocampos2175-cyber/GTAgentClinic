/** Saves in this browser (IndexedDB). Nothing leaves the device. */
import type { Saved, SaveStore } from './host';

const STORE = 'saves';
let db: Promise<IDBDatabase> | undefined;
const open = () => (db ??= new Promise((resolve, reject) => {
  const r = indexedDB.open('gtagentclinic-casos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
}));

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction(STORE, mode);
  const r = work(tx.objectStore(STORE));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(r.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? r.error);
  });
}

export const browserSaves: SaveStore = {
  get: (key) => run('readonly', (s) => s.get(key) as IDBRequest<Saved | undefined>),
  put: async (key, value) => void (await run('readwrite', (s) => s.put(value, key))),
  delete: async (key) => void (await run('readwrite', (s) => s.delete(key))),
};
