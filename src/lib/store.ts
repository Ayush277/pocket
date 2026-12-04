"use client";

import { useSyncExternalStore } from "react";

export type State = {
  favorites: string[];
  history: string[];
  rememberFiles: boolean;
  keepCopies: boolean;
  collapsed: boolean;
  language: string;
  /** Animations and smooth scrolling. */
  motion: boolean;
  /** The animated step-by-step helper on tool pages. */
  guide: boolean;
};

const key = "pocket:state";
const event = "pocket:state";
const initial: State = { favorites: [], history: [], rememberFiles: true, keepCopies: false, collapsed: false, language: "en", motion: true, guide: true };

let cacheRaw: string | null = null;
let cache = initial;

function read(): State {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return cache;
  }
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    try {
      cache = { ...initial, ...(raw ? JSON.parse(raw) : {}) };
    } catch {
      cache = initial;
    }
  }
  return cache;
}

export function update(patch: (s: State) => Partial<State>) {
  const next = { ...read(), ...patch(read()) };
  cache = next;
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {}
  dispatchEvent(new Event(event));
}

function subscribe(notify: () => void) {
  addEventListener(event, notify);
  addEventListener("storage", notify);
  return () => {
    removeEventListener(event, notify);
    removeEventListener("storage", notify);
  };
}

export const useStore = () => useSyncExternalStore(subscribe, read, () => initial);

export const getState = read;

export const toggleFavorite = (slug: string) =>
  update((s) => ({
    favorites: s.favorites.includes(slug) ? s.favorites.filter((f) => f !== slug) : [slug, ...s.favorites],
  }));

export const visit = (slug: string) => update((s) => ({ history: [slug, ...s.history.filter((h) => h !== slug)].slice(0, 20) }));
