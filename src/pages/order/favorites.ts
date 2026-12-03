import { useEffect, useState } from "react";

/**
 * Customer favorites (v49) — saved dishes live in localStorage so they work
 * for guests too; signing in isn't required to keep a shortlist. The
 * "rbk-favorites" event keeps every open view in sync (like the cart).
 */

const FAVORITES_KEY = "rbk.shop.favorites";

export function getFavorites(): number[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is number => typeof x === "number");
  } catch {
    return [];
  }
}

function saveFavorites(ids: number[]) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
  } catch {
    /* storage full/blocked — favorites just don't persist */
  }
  window.dispatchEvent(new Event("rbk-favorites"));
}

export function isFavorite(id: number): boolean {
  return getFavorites().includes(id);
}

export function toggleFavorite(id: number): number[] {
  const current = getFavorites();
  const next = current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id];
  saveFavorites(next);
  return next;
}

/** Live favorites list — re-renders on any change in this tab or others. */
export function useFavorites(): [
  number[],
  { toggle: (id: number) => void; has: (id: number) => boolean },
] {
  const [ids, setIds] = useState<number[]>(() => getFavorites());
  useEffect(() => {
    const refresh = () => setIds(getFavorites());
    window.addEventListener("rbk-favorites", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("rbk-favorites", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return [
    ids,
    {
      toggle: (id: number) => toggleFavorite(id),
      has: (id: number) => ids.includes(id),
    },
  ];
}
