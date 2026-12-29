// One small store, two homes. "shared": the page's database on claude.ai, live on every device that opens the page.
// "local": this browser only, used when the database isn't there (signed out, a plain web host, a file on disk).
// The real product swaps this file for Supabase calls to card_lookup / redeem / submit_listing (see supabase/).
import { seed } from './seed.js';

const NAMES = ['shops', 'deals', 'members', 'redemptions', 'scans'];
const KEY = 'mayura.demo.v1';
const listeners = new Set();
const empty = () => Object.fromEntries(NAMES.map((n) => [n, []]));

export const store = { mode: 'loading', stale: false, ...empty(), subscribe: (fn) => (listeners.add(fn), () => listeners.delete(fn)) };
const changed = () => listeners.forEach((fn) => fn());
const idOf = (name, row) => (name === 'members' ? row.code : row.id);
let db = null;

/* ---- local ---- */
const loadLocal = () => {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* blocked or damaged: start from the samples */ }
  Object.assign(store, saved || seed());
};
const saveLocal = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(NAMES.map((n) => [n, store[n]])))); } catch { /* private window: keep in memory */ } };
function openLocal() {
  store.mode = 'local';
  loadLocal();
  changed();
}
addEventListener('storage', (e) => { if (store.mode === 'local' && e.key === KEY) { loadLocal(); changed(); } });

/* ---- shared ---- */
function openShared(handle) {
  db = handle;
  Object.assign(store, empty(), { mode: 'loading' });
  const first = new Set(NAMES);
  const slow = setTimeout(() => { store.stale = true; changed(); }, 10000);
  for (const name of NAMES) {
    db.collection(name).onSnapshot((snap) => {
      // acquire() can leave an empty document behind, so rows without their key are not rows.
      store[name] = snap.docs.map((d) => d.data()).filter((r) => r && idOf(name, r));
      if (!snap.metadata.fromCache) first.delete(name);
      if (!first.size) { clearTimeout(slow); store.mode = 'shared'; store.stale = false; }
      changed();
    }, () => { clearTimeout(slow); store.stale = true; changed(); });
  }
}

export async function open() {
  if (!window.claude?.use) return openLocal();
  const wait = window.claude.use('db').catch(() => null);
  const got = await Promise.race([wait, new Promise((r) => setTimeout(r, 12000, null))]);
  if (got) return openShared(got);
  openLocal();
  const late = await wait; // the viewer can answer after a minute: move over when it does
  if (late) openShared(late);
}

/* ---- writes ---- */
export async function put(name, row) {
  const id = idOf(name, row);
  if (db) { await db.collection(name).doc(id).set(row); return; }
  store[name] = [...store[name].filter((r) => idOf(name, r) !== id), row];
  saveLocal(); changed();
}
export const patch = (name, id, change) => {
  const row = store[name].find((r) => idOf(name, r) === id);
  if (!row) throw new Error('That record is no longer there.');
  return db ? db.collection(name).doc(id).update(change) : put(name, { ...row, ...change });
};
/** Save only if nothing is saved there yet. True if this call got the slot. */
export async function claim(name, row) {
  const id = idOf(name, row);
  if (!db) {
    loadLocal(); // another tab may have taken it
    if (store[name].some((r) => idOf(name, r) === id)) return false;
    await put(name, row);
    return true;
  }
  const doc = db.collection(name).doc(id);
  const lease = await doc.acquire({ holder: crypto.randomUUID(), ttlMs: 8000 });
  if (!lease.acquired) return false;
  const cur = await doc.get();
  if (cur.exists && idOf(name, cur.data())) return false;
  await doc.set(row);
  return true;
}
export async function reset(onStep = () => {}) {
  const next = seed();
  if (!db) { Object.assign(store, next); saveLocal(); changed(); return; }
  const jobs = [];
  for (const n of NAMES) {
    const keep = new Set(next[n].map((r) => idOf(n, r)));
    for (const r of store[n]) if (!keep.has(idOf(n, r))) jobs.push(() => db.collection(n).doc(idOf(n, r)).delete());
    for (const r of next[n]) jobs.push(() => db.collection(n).doc(idOf(n, r)).set(r));
  }
  for (let i = 0; i < jobs.length; i++) {
    try { await jobs[i](); } catch (e) {
      if (!['resource_exhausted', 'unavailable'].includes(e?.code)) throw e;
      await new Promise((r) => setTimeout(r, 2500));
      await jobs[i]();
    }
    onStep(i + 1, jobs.length);
  }
}
