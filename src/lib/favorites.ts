/**
 * Favourite homes, kept in the visitor's browser (localStorage), so they survive a reload and
 * a visit tomorrow. A small snapshot of each home is stored, so the favourites panel can show
 * them without asking the server. Changes are shared between open tabs.
 */
import { useSyncExternalStore } from "react";
import type { Listing } from "@/data/gold-estates";
import { syncFavorites } from "./interest";

export interface Favorite {
  /** Reference, e.g. GE_APP_ALICA_I7474 (or the sample id). */
  id: string;
  pid?: number | undefined;
  title: string;
  town: string;
  region: string;
  img: string;
  price: number;
  beds: number;
  baths: number;
  m2: number;
  savedAt: string;
}

const KEY = "ge.favorites.v1";
const MAX = 100;
const listeners = new Set<() => void>();
let cache: Favorite[] | null = null;

function read(): Favorite[] {
  if (cache) return cache;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    const list = raw ? (JSON.parse(raw) as Favorite[]) : [];
    cache = Array.isArray(list) ? list.filter((f) => f && typeof f.id === "string") : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(list: Favorite[], share = true) {
  cache = list.slice(0, MAX);
  if (share) syncFavorites(cache);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Private mode or storage full: favourites then last for this visit only.
  }
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    cache = null;
    listeners.forEach((l) => l());
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const EMPTY: Favorite[] = [];

export function useFavorites(): Favorite[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function useIsFavorite(id: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => read().some((f) => f.id === id),
    () => false,
  );
}

export const favoriteActions = {
  toggle(l: Listing) {
    const list = read();
    if (list.some((f) => f.id === l.id)) {
      write(list.filter((f) => f.id !== l.id));
      return false;
    }
    write([
      {
        id: l.id,
        pid: l.pid,
        title: l.title,
        town: l.town,
        region: l.region,
        img: l.img,
        price: l.price,
        beds: l.beds,
        baths: l.baths,
        m2: l.m2,
        savedAt: new Date().toISOString(),
      },
      ...list,
    ]);
    return true;
  },
  remove(id: string) {
    write(read().filter((f) => f.id !== id));
  },
  clear() {
    write([]);
  },
};

/** Favourites saved for this person on the server (mail link): merged with this browser's. */
export function restoreFavorites(list: unknown[]) {
  const mine = read();
  const have = new Set(mine.map((f) => f.id));
  const extra = (list as Favorite[]).filter(
    (f) => f && typeof f.id === "string" && typeof f.title === "string" && !have.has(f.id),
  );
  const merged = [...mine, ...extra];
  // Shared back when this browser had some the server did not know yet.
  write(
    merged,
    mine.some((f) => !(list as Favorite[]).some((x) => x?.id === f.id)),
  );
}

/** Open / close the favourites panel from anywhere (header heart, cards). */
const panelListeners = new Set<() => void>();
let panelOpen = false;
export const favoritesPanel = {
  open() {
    panelOpen = true;
    panelListeners.forEach((l) => l());
  },
  close() {
    panelOpen = false;
    panelListeners.forEach((l) => l());
  },
};
export function useFavoritesPanel(): boolean {
  return useSyncExternalStore(
    (l) => {
      panelListeners.add(l);
      return () => panelListeners.delete(l);
    },
    () => panelOpen,
    () => false,
  );
}
