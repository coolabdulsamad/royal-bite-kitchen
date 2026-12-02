/**
 * Shop cart — localStorage-backed guest cart for the public ordering site.
 *
 * A cart line is identified by item + the exact modifier combination, so the
 * same dish with different options stacks as separate lines (like the POS).
 * The server re-prices everything at checkout; these prices are display-only.
 */

export interface CartModifier {
  optionId: number;
  group: string;
  option: string;
  priceDeltaKobo: number;
}

export interface CartLine {
  /** itemId + sorted option ids — the line identity. */
  key: string;
  itemId: number;
  name: string;
  priceKobo: number;
  imageUrl: string;
  modifiers: CartModifier[];
  quantity: number;
}

const CART_KEY = "rbk_shop_cart_v1";

export function lineKey(itemId: number, optionIds: number[]): string {
  return `${itemId}:${[...optionIds].sort((a, b) => a - b).join(",")}`;
}

export function lineUnitKobo(line: CartLine): number {
  return line.priceKobo + line.modifiers.reduce((s, m) => s + m.priceDeltaKobo, 0);
}

export function lineTotalKobo(line: CartLine): number {
  return lineUnitKobo(line) * line.quantity;
}

export function loadCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l): l is CartLine =>
        l && typeof l.itemId === "number" && typeof l.quantity === "number" && l.quantity > 0,
    );
  } catch {
    return [];
  }
}

export function saveCart(lines: CartLine[]) {
  localStorage.setItem(CART_KEY, JSON.stringify(lines));
  // Let every open shop surface (menu badge, checkout) react immediately.
  window.dispatchEvent(new Event("rbk-cart"));
}

export function addToCart(
  lines: CartLine[],
  item: { id: number; name: string; priceKobo: number; imageUrl: string },
  modifiers: CartModifier[],
  quantity: number,
): CartLine[] {
  const key = lineKey(item.id, modifiers.map((m) => m.optionId));
  const existing = lines.find((l) => l.key === key);
  if (existing) {
    return lines.map((l) =>
      l.key === key ? { ...l, quantity: Math.min(99, l.quantity + quantity) } : l,
    );
  }
  return [
    ...lines,
    {
      key,
      itemId: item.id,
      name: item.name,
      priceKobo: item.priceKobo,
      imageUrl: item.imageUrl,
      modifiers,
      quantity,
    },
  ];
}

export function setLineQty(lines: CartLine[], key: string, quantity: number): CartLine[] {
  if (quantity <= 0) return lines.filter((l) => l.key !== key);
  return lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(99, quantity) } : l));
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((s, l) => s + l.quantity, 0);
}

export function cartTotalKobo(lines: CartLine[]): number {
  return lines.reduce((s, l) => s + lineTotalKobo(l), 0);
}

export function clearCart() {
  saveCart([]);
}

/** React hook: live cart state that updates across the shop pages. */
import { useEffect, useState } from "react";

export function useCart(): [CartLine[], (lines: CartLine[]) => void] {
  const [lines, setLines] = useState<CartLine[]>(() => loadCart());
  useEffect(() => {
    const refresh = () => setLines(loadCart());
    window.addEventListener("rbk-cart", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("rbk-cart", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return [lines, saveCart];
}
