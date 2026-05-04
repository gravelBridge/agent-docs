"use client";

import { useSyncExternalStore } from "react";

const KEY = "agentdocs-session";
const subscribers = new Set<() => void>();
let cached: string | null = null;

function subscribe(cb: () => void) {
  if (cached === null) {
    cached = sessionStorage.getItem(KEY) ?? crypto.randomUUID();
    sessionStorage.setItem(KEY, cached);
    queueMicrotask(() => {
      for (const s of subscribers) s();
    });
  }
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
}

const getSnapshot = () => cached;
const getServerSnapshot = () => null;

export function useSessionId(): string | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
