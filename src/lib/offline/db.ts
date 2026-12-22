// Device storage for downloaded practice packs and answers waiting to sync.
export type PackQuestion = { id: string; stem: string; correct: number; explanation: string | null; options: { label: number; text: string }[] };
export type Pack = { chapter_id: string; name: string; number: number; subject: string; owner: string; saved_at: string; questions: PackQuestion[] };
export type Queued = { key: string; owner: string; run_id: string; question_id: string; label: number; answered_at: string };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("trivuz-offline", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("packs", { keyPath: "chapter_id" });
      r.result.createObjectStore("queue", { keyPath: "key" });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function tx<T>(store: "packs" | "queue", mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => { db.close(); resolve(req.result); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}
export const listPacks = () => tx<Pack[]>("packs", "readonly", (s) => s.getAll());
export const savePack = (p: Pack) => tx("packs", "readwrite", (s) => s.put(p));
export const removePack = (id: string) => tx("packs", "readwrite", (s) => s.delete(id));
export const listQueue = () => tx<Queued[]>("queue", "readonly", (s) => s.getAll());
export const enqueue = (q: Queued) => tx("queue", "readwrite", (s) => s.put(q));
export const dequeue = (key: string) => tx("queue", "readwrite", (s) => s.delete(key));
