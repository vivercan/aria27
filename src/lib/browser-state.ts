"use client";

import { useCallback, useSyncExternalStore } from "react";

type StorageKind = "local" | "session";
const CHANGE_EVENT = "aria:storage-change";
const volatileValues = new Map<string, string | null>();

function storage(kind: StorageKind): Storage {
  return kind === "local" ? window.localStorage : window.sessionStorage;
}

export function readBrowserStorage(key: string, kind: StorageKind = "local"): string | null {
  if (typeof window === "undefined") return null;
  const cacheKey = `${kind}:${key}`;
  if (volatileValues.has(cacheKey)) return volatileValues.get(cacheKey) ?? null;
  try { return storage(kind).getItem(key); } catch { return null; }
}

export function writeBrowserStorage(key: string, value: string | null, kind: StorageKind = "local") {
  if (typeof window === "undefined") return;
  const cacheKey = `${kind}:${key}`;
  try {
    if (value === null) storage(kind).removeItem(key);
    else storage(kind).setItem(key, value);
    volatileValues.delete(cacheKey);
  } catch {
    // Keep preferences usable for this tab when browser storage is blocked/full.
    volatileValues.set(cacheKey, value);
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { key, kind } }));
}

export function subscribeBrowserStorage(key: string, kind: StorageKind, notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== key) return;
    try { if (event.storageArea && event.storageArea !== storage(kind)) return; } catch { return; }
    volatileValues.delete(`${kind}:${key}`);
    notify();
  };
  const onLocalChange = (event: Event) => {
    const detail = (event as CustomEvent<{ key: string; kind: StorageKind }>).detail;
    if (detail.key === key && detail.kind === kind) notify();
  };
  // Legacy callers write directly to storage; refocus refreshes their values.
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onLocalChange);
  window.addEventListener("focus", notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onLocalChange);
    window.removeEventListener("focus", notify);
  };
}

export function useBrowserStorage(key: string, fallback = "", kind: StorageKind = "local") {
  const subscribe = useCallback((notify: () => void) => subscribeBrowserStorage(key, kind, notify), [key, kind]);
  const getSnapshot = useCallback(() => readBrowserStorage(key, kind) ?? fallback, [key, kind, fallback]);
  const getServerSnapshot = useCallback(() => fallback, [fallback]);
  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setValue = useCallback((next: string | null) => writeBrowserStorage(key, next, kind), [key, kind]);
  return [value, setValue] as const;
}

function subscribeOnline(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => { window.removeEventListener("online", notify); window.removeEventListener("offline", notify); };
}
export function useOnlineStatus() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

function subscribeLocation(notify: () => void) {
  window.addEventListener("popstate", notify);
  return () => window.removeEventListener("popstate", notify);
}
export function useBrowserQuery(name: string) {
  return useSyncExternalStore(subscribeLocation, () => new URLSearchParams(window.location.search).get(name) || "", () => "");
}
