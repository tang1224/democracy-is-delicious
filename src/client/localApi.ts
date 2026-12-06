// Standalone mode: the game API (src/server/routes/api.ts) runs inside the browser on a
// localStorage-backed store. No Reddit, no server. Progress lives only in this browser.
import { makeApi } from '../server/routes/api';
import type { Store } from '../server/core/store';

const KEY = 'democracy-is-delicious:v1';
type Dump = { kv: [string, string][]; h: [string, [string, string][]][]; z: [string, [string, number][]][] };

const createLocalStore = (): Store => {
  const kv = new Map<string, string>();
  const h = new Map<string, Map<string, string>>();
  const z = new Map<string, Map<string, number>>();
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Dump | null;
    if (d) {
      d.kv.forEach(([k, v]) => kv.set(k, v));
      d.h.forEach(([k, m]) => h.set(k, new Map(m)));
      d.z.forEach(([k, m]) => z.set(k, new Map(m)));
    }
  } catch { /* corrupt or unavailable storage: start fresh */ }
  const save = () => {
    try {
      const d: Dump = { kv: [...kv], h: [...h].map(([k, m]) => [k, [...m]]), z: [...z].map(([k, m]) => [k, [...m]]) };
      localStorage.setItem(KEY, JSON.stringify(d));
    } catch { /* private mode / quota: keep playing in memory */ }
  };
  const hash = (k: string) => h.get(k) ?? (h.set(k, new Map()), h.get(k)!);
  const zset = (k: string) => z.get(k) ?? (z.set(k, new Map()), z.get(k)!);
  return {
    get: async (k) => kv.get(k),
    set: async (k, v) => { kv.set(k, v); save(); return 'OK'; },
    hGet: async (k, f) => h.get(k)?.get(f),
    hSet: async (k, fv) => { const m = hash(k); let n = 0; for (const [f, v] of Object.entries(fv)) { if (!m.has(f)) n++; m.set(f, v); } save(); return n; },
    hGetAll: async (k) => Object.fromEntries(h.get(k) ?? []),
    hIncrBy: async (k, f, v) => { const m = hash(k); const n = Number(m.get(f) ?? 0) + v; m.set(f, String(n)); save(); return n; },
    zAdd: async (k, ...ms) => { const s = zset(k); let n = 0; for (const m of ms) { if (!s.has(m.member)) n++; s.set(m.member, m.score); } save(); return n; },
    zIncrBy: async (k, m, v) => { const s = zset(k); const n = (s.get(m) ?? 0) + v; s.set(m, n); save(); return n; },
    zScore: async (k, m) => z.get(k)?.get(m),
    zRem: async (k, ms) => { const s = z.get(k); let n = 0; for (const m of ms) if (s?.delete(m)) n++; save(); return n; },
    zRange: async (k, start, stop, opt) => {
      const arr = [...(z.get(k) ?? [])].map(([member, score]) => ({ member, score })).sort((a, b) => a.score - b.score);
      if (opt?.reverse) arr.reverse();
      return arr.slice(start, stop === -1 ? undefined : stop + 1);
    },
  };
};

let app: ReturnType<typeof makeApi> | null = null;
export const localFetch = (path: string, init: { method: string; body?: string }) => {
  app ??= makeApi({ store: createLocalStore(), username: async () => 'you' });
  return app.fetch(new Request('http://local' + path, { method: init.method, headers: { 'content-type': 'application/json' }, ...(init.body === undefined ? {} : { body: init.body }) }));
};
