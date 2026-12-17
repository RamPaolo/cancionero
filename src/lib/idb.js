/* Guardado grande en este equipo (grabaciones de voz) con IndexedDB */
const DB = 'fdp3', STORE = 'archivos';
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(STORE, mode); const st = t.objectStore(STORE); const r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
export const idbSet = (k, v) => tx('readwrite', (s) => s.put(v, k));
export const idbGet = (k) => tx('readonly', (s) => s.get(k));
export const idbDel = (k) => tx('readwrite', (s) => s.delete(k));
export const idbKeys = () => tx('readonly', (s) => s.getAllKeys());
