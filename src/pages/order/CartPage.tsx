import { Link, useNavigate } from "react-router";
import { Minus, Plus, ShoppingBag, Trash2, UtensilsCrossed } from "lucide-react";
import AppShell from "./AppShell";
import { DishImage } from "./DishCard";
import {
  cartTotalKobo,
  clearCart,
  lineTotalKobo,
  lineUnitKobo,
  setLineQty,
  useCart,
} from "./cart";
import { APP, formatShopNaira } from "./shopTheme";

/** Cart — every line with qty steppers, subtotal, checkout shortcut. */
export default function CartPage() {
  const navigate = useNavigate();
  const [cart, setCart] = useCart();
  const total = cartTotalKobo(cart);

  function setQty(key: string, qty: number) {
    setCart(setLineQty(cart, key, qty));
  }

  if (cart.length === 0) {
    return (
      <AppShell title="Cart">
        <div className="flex flex-col items-center px-5 pt-20 text-center" data-testid="cart-empty">
          <span
            className="flex h-20 w-20 items-center justify-center rounded-full"
            style={{ background: APP.nightSoft, color: APP.gold }}
          >
            <ShoppingBag className="h-9 w-9" />
          </span>
          <h1 className="mt-5 font-display text-2xl" style={{ color: APP.night }}>
            Your cart is empty
          </h1>
          <p className="mt-2 max-w-xs text-sm" style={{ color: APP.inkSoft }}>
            Add a few dishes from the menu and they'll land here — jollof is calling.
          </p>
          <Link
            to="/order"
            className="mt-6 flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white"
            style={{ background: APP.purple }}
            data-testid="cart-browse"
          >
            <UtensilsCrossed className="h-4 w-4" />
            Browse the menu
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Cart">
      <div className="mx-auto max-w-[1440px] px-5 pt-6 md:px-8" data-testid="cart-page">
        <h1 className="font-display text-3xl md:text-4xl" style={{ color: APP.night }}>
          Your order
        </h1>
        <p className="mt-1 text-sm" style={{ color: APP.inkSoft }}>
          {cart.length} item{cart.length === 1 ? "" : "s"} · review before checkout
        </p>

        <div className="mt-5 lg:grid lg:grid-cols-[1fr_360px] lg:gap-8">
          <div className="space-y-3">
            {cart.map((line) => {
              const key = line.key;
              const unit = lineUnitKobo(line);
              return (
                <div
                  key={key}
                  className="flex gap-3 rounded-2xl bg-white p-3 shadow-[0_2px_10px_rgba(36,16,51,0.06)] md:p-4"
                  data-testid={`cart-line-${line.itemId}`}
                >
                  <DishImage
                    item={{ id: line.itemId, name: line.name, priceKobo: line.priceKobo, imageUrl: line.imageUrl || null }}
                    className="h-20 w-20 shrink-0 rounded-xl md:h-24 md:w-24"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-bold" style={{ color: APP.night }}>
                        {line.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => setQty(key, 0)}
                        aria-label={`Remove ${line.name}`}
                        className="p-0.5"
                        data-testid={`cart-remove-${line.itemId}`}
                      >
                        <Trash2 className="h-4 w-4" style={{ color: APP.inkSoft }} />
                      </button>
                    </div>
                    {line.modifiers.length > 0 && (
                      <p className="mt-0.5 truncate text-xs" style={{ color: APP.inkSoft }}>
                        {line.modifiers.map((m) => m.option).join(" · ")}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setQty(key, Math.max(0, line.quantity - 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-full"
                          style={{ background: APP.cream, color: APP.ink }}
                          aria-label="Decrease quantity"
                          data-testid={`cart-minus-${line.itemId}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-bold" data-testid={`cart-qty-${line.itemId}`}>
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQty(key, Math.min(99, line.quantity + 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-white"
                          style={{ background: APP.orange }}
                          aria-label="Increase quantity"
                          data-testid={`cart-plus-${line.itemId}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-sm font-bold" style={{ color: APP.purple }}>
                        {formatShopNaira(lineTotalKobo(line))}
                      </p>
                    </div>
                    <p className="mt-1 text-[11px]" style={{ color: APP.inkSoft }}>
                      {formatShopNaira(unit)} each
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Summary */}
          <div className="mt-6 lg:mt-0 lg:self-start lg:sticky lg:top-24">
            <div
              className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
              data-testid="cart-summary"
            >
              <div className="flex items-center justify-between text-sm">
                <span style={{ color: APP.inkSoft }}>Subtotal</span>
                <span className="font-bold" style={{ color: APP.night }}>
                  {formatShopNaira(total)}
                </span>
              </div>
              <p className="mt-1 text-[11px]" style={{ color: APP.inkSoft }}>
                Delivery fee is added at checkout based on your zone.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate("/order/checkout")}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-full py-4 text-sm font-bold text-white shadow-lg"
              style={{ background: APP.orange }}
              data-testid="cart-checkout"
            >
              Go to checkout · {formatShopNaira(total)}
            </button>

            <button
              type="button"
              onClick={() => {
                clearCart();
              }}
              className="mt-3 w-full text-center text-xs font-semibold"
              style={{ color: APP.inkSoft }}
              data-testid="cart-clear"
            >
              Clear cart
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
