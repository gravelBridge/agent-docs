"use client";

import { useSyncExternalStore } from "react";
import { animals, uniqueNamesGenerator } from "unique-names-generator";

export type LocalUser = { name: string; color: string };

const KEY = "agentdocs-user";
const subscribers = new Set<() => void>();
let cached: LocalUser | null = null;

function readLocalStorage(): LocalUser | null {
  if (typeof localStorage === "undefined") return null;
  const v = localStorage.getItem(KEY);
  if (!v) return null;
  try {
    return JSON.parse(v) as LocalUser;
  } catch {
    return null;
  }
}

function generate(): LocalUser {
  return {
    name: uniqueNamesGenerator({ dictionaries: [animals], style: "capital" }),
    color: `hsl(${Math.floor(Math.random() * 360)} 70% 50%)`,
  };
}

function subscribe(cb: () => void) {
  // Lazy init on first subscribe (always client-side)
  if (cached === null) {
    cached = readLocalStorage() ?? generate();
    localStorage.setItem(KEY, JSON.stringify(cached));
    queueMicrotask(() => {
      for (const s of subscribers) s();
    });
  }
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
}

function getSnapshot(): LocalUser | null {
  return cached;
}

function getServerSnapshot(): LocalUser | null {
  return null;
}

export function useLocalUser(): LocalUser | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
