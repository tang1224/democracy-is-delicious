// Player-uploaded avatar. The original file is stored as-is (a Blob) in this browser's IndexedDB and never sent anywhere.
import { useEffect, useState } from 'react';

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const OK_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];
const DB = 'democracy-is-delicious';
const STORE = 'kv';
const KEY = 'avatar';

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const rq = indexedDB.open(DB, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => reject(rq.error);
  });
const tx = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const rq = fn(db.transaction(STORE, mode).objectStore(STORE));
    rq.onsuccess = () => { resolve(rq.result); db.close(); };
    rq.onerror = () => { reject(rq.error); db.close(); };
  });
};

let url: string | null = null;
let loaded = false;
const subs = new Set<() => void>();
const publish = (blob: Blob | null) => {
  if (url) URL.revokeObjectURL(url);
  url = blob ? URL.createObjectURL(blob) : null;
  loaded = true;
  subs.forEach((f) => f());
};
const load = () => {
  if (loaded) return;
  loaded = true; // only try once
  tx<Blob | undefined>('readonly', (s) => s.get(KEY)).then((b) => { if (b) publish(b); }).catch(() => undefined);
};

export type AvatarError = 'type' | 'size' | 'broken' | 'storage';
const decodes = (blob: Blob) =>
  new Promise<boolean>((resolve) => {
    const u = URL.createObjectURL(blob);
    const im = new Image();
    im.onload = () => { URL.revokeObjectURL(u); resolve(true); };
    im.onerror = () => { URL.revokeObjectURL(u); resolve(false); };
    im.src = u;
  });

/** Validates and saves the file untouched. Resolves null on success, or why it was refused. */
export const saveAvatar = async (file: File): Promise<AvatarError | null> => {
  if (!OK_TYPES.includes(file.type)) return 'type';
  if (file.size > MAX_AVATAR_BYTES) return 'size';
  if (!(await decodes(file))) return 'broken';
  try {
    await tx('readwrite', (s) => s.put(file, KEY));
  } catch {
    return 'storage';
  }
  publish(file);
  return null;
};
export const clearAvatar = async () => {
  try { await tx('readwrite', (s) => s.delete(KEY)); } catch { /* nothing stored */ }
  publish(null);
};

/** Object URL of the player's avatar, or null for the default art. */
export const useAvatar = (): string | null => {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    subs.add(f);
    load();
    return () => { subs.delete(f); };
  }, []);
  return url;
};
