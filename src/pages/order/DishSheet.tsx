import { useMemo, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { APP, formatShopNaira } from "./shopTheme";
import { addToCart, type CartModifier } from "./cart";
import { DishImage, type ShopItem } from "./DishCard";

/**
 * Dish detail bottom sheet — photo, description, modifier groups
 * (single choice per group; required groups must be picked), quantity
 * stepper and an add-to-cart bar. Mirrors how the POS builds a line,
 * so the cart identity (item + exact options) stays consistent.
 */
export default function DishSheet({
  item,
  cart,
  setCart,
  onClose,
}: {
  item: ShopItem;
  cart: ReturnType<typeof import("./cart").useCart>[0];
  setCart: ReturnType<typeof import("./cart").useCart>[1];
  onClose: () => void;
}) {
  const groups = item.modifierGroups ?? [];
  const [picked, setPicked] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const g of groups) {
      if (g.required && g.options.length === 1) init[g.name] = g.options[0].id;
    }
    return init;
  });
  const [qty, setQty] = useState(1);

  const modifiers: CartModifier[] = useMemo(
    () =>
      groups
        .filter((g) => picked[g.name] !== undefined)
        .map((g) => {
          const opt = g.options.find((o) => o.id === picked[g.name])!;
          return { optionId: opt.id, group: g.name, option: opt.name, priceDeltaKobo: opt.priceDeltaKobo };
        }),
    [groups, picked],
  );

  const missingRequired = groups.filter((g) => g.required && picked[g.name] === undefined);
  const unitKobo =
    item.priceKobo + modifiers.reduce((s, m) => s + m.priceDeltaKobo, 0);

  function add() {
    setCart(addToCart(cart, { id: item.id, name: item.name, priceKobo: item.priceKobo, imageUrl: item.imageUrl ?? "" }, modifiers, qty));
    onClose();
  }

  return (
    <div className="fixed inset-0 z-40" data-testid={`dish-sheet-${item.id}`}>
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 mx-auto max-w-md overflow-hidden rounded-t-3xl bg-white sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:bottom-auto sm:-translate-x-1/2 sm:-translate-y-1/2 sm:max-w-lg sm:rounded-3xl sm:shadow-2xl">
        <div className="relative">
          <DishImage item={item} className="h-44 w-full sm:h-56" />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white"
            aria-label="Close"
            data-testid="dish-sheet-close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[52vh] overflow-y-auto p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-2xl">{item.name}</h2>
            <p className="text-lg font-bold" style={{ color: APP.purple }}>
              {formatShopNaira(item.priceKobo)}
            </p>
          </div>
          {item.description ? (
            <p className="mt-1 text-sm" style={{ color: APP.inkSoft }}>{item.description}</p>
          ) : null}

          {groups.map((g) => (
            <div key={g.name} className="mt-5">
              <p className="text-xs font-bold uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                {g.name} {g.required ? <span style={{ color: APP.orange }}>· required</span> : null}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {g.options.map((o) => {
                  const active = picked[g.name] === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setPicked((p) => ({ ...p, [g.name]: o.id }))}
                      className="rounded-full border px-3.5 py-1.5 text-sm font-semibold"
                      style={{
                        borderColor: active ? APP.purple : "#E4D9CC",
                        background: active ? `${APP.purple}12` : "#fff",
                        color: active ? APP.purple : APP.ink,
                      }}
                      data-testid={`opt-${o.id}`}
                    >
                      {o.name}
                      {o.priceDeltaKobo > 0 ? ` · +${formatShopNaira(o.priceDeltaKobo)}` : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="mt-6 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
              Quantity
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="flex h-9 w-9 items-center justify-center rounded-full border"
                style={{ borderColor: "#E4D9CC" }}
                aria-label="Less"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-6 text-center text-lg font-bold">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(99, q + 1))}
                className="flex h-9 w-9 items-center justify-center rounded-full text-white"
                style={{ background: APP.purple }}
                aria-label="More"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="border-t p-4" style={{ borderColor: "#F1E7D9" }}>
          {missingRequired.length > 0 ? (
            <p className="mb-2 text-xs font-semibold" style={{ color: APP.orange }}>
              Pick a {missingRequired[0].name.toLowerCase()} first
            </p>
          ) : null}
          <button
            type="button"
            onClick={add}
            disabled={missingRequired.length > 0}
            className="w-full rounded-2xl py-3.5 text-sm font-bold uppercase tracking-[0.12em] text-white disabled:opacity-40"
            style={{ background: APP.orange }}
            data-testid="dish-add"
          >
            Add to tray · {formatShopNaira(unitKobo * qty)}
          </button>
        </div>
      </div>
    </div>
  );
}
