import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Minus, Plus, ShoppingBag, X } from "lucide-react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../api/router";
import { trpc } from "@/providers/trpc";
import {
  addToCart,
  cartCount,
  cartTotalKobo,
  useCart,
  type CartModifier,
} from "./cart";
import { useCustomer } from "./customer";
import { NOISE_BG, SHOP, formatShopNaira } from "./shopTheme";

type Catalog = inferRouterOutputs<AppRouter>["webshop"]["catalog"];
type ShopItem = Catalog["categories"][number]["items"][number];

/* ─── Item modal: modifiers + quantity + add ─── */
function ItemModal({
  item,
  onClose,
}: {
  item: ShopItem;
  onClose: () => void;
}) {
  const [, setCart] = useCart();
  const [qty, setQty] = useState(1);
  // groupId -> chosen option ids (single-select groups keep one entry)
  const [chosen, setChosen] = useState<Record<number, number[]>>({});

  const modifiers: CartModifier[] = item.modifierGroups.flatMap((g) =>
    (chosen[g.id] ?? [])
      .map((oid) => g.options.find((o) => o.id === oid))
      .filter((o): o is NonNullable<typeof o> => Boolean(o))
      .map((o) => ({
        optionId: o.id,
        group: g.name,
        option: o.name,
        priceDeltaKobo: o.priceDeltaKobo,
      })),
  );
  const unitKobo = item.priceKobo + modifiers.reduce((s, m) => s + m.priceDeltaKobo, 0);
  const missingRequired = item.modifierGroups.some(
    (g) => g.required && (chosen[g.id] ?? []).length === 0,
  );

  function toggle(groupId: number, optionId: number, selectionType: string) {
    setChosen((prev) => {
      const cur = prev[groupId] ?? [];
      if (selectionType === "single") {
        return { ...prev, [groupId]: cur.includes(optionId) ? [] : [optionId] };
      }
      return {
        ...prev,
        [groupId]: cur.includes(optionId)
          ? cur.filter((id) => id !== optionId)
          : [...cur, optionId],
      };
    });
  }

  function add() {
    if (missingRequired) return;
    setCart(
      addToCart(
        // read fresh — another tab may have changed it
        JSON.parse(localStorage.getItem("rbk_shop_cart_v1") ?? "[]"),
        { id: item.id, name: item.name, priceKobo: item.priceKobo, imageUrl: item.imageUrl },
        modifiers,
        qty,
      ),
    );
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
      onClick={onClose}
      data-testid="item-modal"
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto bg-[color:var(--shop-cream)]"
        style={{ border: `1px solid ${SHOP.line}` }}
        onClick={(e) => e.stopPropagation()}
      >
        {item.imageUrl ? (
          <img src={item.imageUrl} alt={item.name} className="h-56 w-full object-cover" />
        ) : (
          <div
            className="flex h-40 w-full items-center justify-center"
            style={{ background: SHOP.purple, backgroundImage: NOISE_BG }}
          >
            <span className="font-display text-7xl uppercase" style={{ color: SHOP.cream }}>
              {item.name.charAt(0)}
            </span>
          </div>
        )}
        <div className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl uppercase leading-none tracking-tight">
                {item.name}
              </h2>
              {item.description && (
                <p className="mt-2 text-sm leading-relaxed" style={{ color: SHOP.inkSoft }}>
                  {item.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1"
              data-testid="item-modal-close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {item.modifierGroups.map((g) => (
            <div key={g.id} className="mt-5" data-testid={`mod-group-${g.id}`}>
              <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: SHOP.inkSoft }}>
                {g.name}
                {g.required ? " *" : ""}
                {g.selectionType === "single" ? " · choose one" : " · choose any"}
              </p>
              <div className="mt-2 grid grid-cols-1" style={{ borderTop: `1px solid ${SHOP.line}` }}>
                {g.options.map((o) => {
                  const active = (chosen[g.id] ?? []).includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => toggle(g.id, o.id, g.selectionType)}
                      className="flex items-center justify-between px-3 py-2.5 text-left text-sm transition-colors"
                      style={{
                        borderBottom: `1px solid ${SHOP.line}`,
                        background: active ? SHOP.purple : "transparent",
                        color: active ? SHOP.cream : SHOP.ink,
                      }}
                      data-testid={`mod-option-${o.id}`}
                    >
                      <span>{o.name}</span>
                      {o.priceDeltaKobo !== 0 && (
                        <span className="font-semibold">
                          {o.priceDeltaKobo > 0 ? "+" : "−"}
                          {formatShopNaira(Math.abs(o.priceDeltaKobo))}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="mt-6 flex items-center justify-between">
            <div className="flex items-center" style={{ border: `1px solid ${SHOP.line}` }}>
              <button
                type="button"
                className="px-3 py-2"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Less"
                data-testid="qty-minus"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-8 text-center font-semibold" data-testid="qty-value">{qty}</span>
              <button
                type="button"
                className="px-3 py-2"
                onClick={() => setQty((q) => Math.min(99, q + 1))}
                aria-label="More"
                data-testid="qty-plus"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <p className="font-display text-2xl" data-testid="modal-line-total">
              {formatShopNaira(unitKobo * qty)}
            </p>
          </div>

          <button
            type="button"
            onClick={add}
            disabled={missingRequired}
            className="mt-5 w-full py-3.5 text-sm font-bold uppercase tracking-[0.2em] transition-opacity disabled:opacity-40"
            style={{ background: SHOP.purple, color: SHOP.cream, backgroundImage: NOISE_BG }}
            data-testid="add-to-cart"
          >
            {missingRequired ? "Choose required options" : `Add to order · ${formatShopNaira(unitKobo * qty)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── One menu cell in the ink grid ─── */
function ItemCard({ item, onOpen, index }: { item: ShopItem; onOpen: () => void; index: number }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="shop-cell group flex flex-col bg-[color:var(--shop-cream)] text-left"
      style={{ animationDelay: `${Math.min(index, 12) * 40}ms` }}
      data-testid={`shop-item-${item.id}`}
    >
      {item.imageUrl ? (
        <div className="overflow-hidden">
          <img
            src={item.imageUrl}
            alt={item.name}
            loading="lazy"
            className="aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </div>
      ) : (
        <div
          className="flex aspect-square w-full items-center justify-center"
          style={{ background: SHOP.creamSoft }}
        >
          <span className="font-display text-6xl uppercase" style={{ color: SHOP.purple }}>
            {item.name.charAt(0)}
          </span>
        </div>
      )}
      <div className="flex flex-1 flex-col p-3" style={{ borderTop: `1px solid ${SHOP.line}` }}>
        <p className="text-sm font-bold uppercase leading-tight tracking-wide">{item.name}</p>
        {item.description && (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed" style={{ color: SHOP.inkSoft }}>
            {item.description}
          </p>
        )}
        <p className="mt-auto pt-2 text-base font-extrabold" style={{ color: SHOP.purpleDeep }}>
          {formatShopNaira(item.priceKobo)}
        </p>
      </div>
    </button>
  );
}

/* ─── Menu page ─── */
export default function OrderMenuPage() {
  const catalog = trpc.webshop.catalog.useQuery(undefined, {
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  const [cart] = useCart();
  const [customer] = useCustomer();
  const [openItem, setOpenItem] = useState<ShopItem | null>(null);
  const [activeCat, setActiveCat] = useState<number | null>(null);
  const navigate = useNavigate();
  const sectionRefs = useRef<Record<number, HTMLElement | null>>({});

  const cats = useMemo(() => catalog.data?.categories ?? [], [catalog.data]);

  // Scroll-spy for the category strip.
  useEffect(() => {
    if (cats.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActiveCat(Number(e.target.getAttribute("data-cat")));
        }
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    for (const c of cats) {
      const el = sectionRefs.current[c.id];
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [cats]);

  const count = cartCount(cart);
  const total = cartTotalKobo(cart);

  return (
    <div className="min-h-screen bg-[color:var(--shop-cream)] text-[color:var(--shop-ink)]" data-testid="shop-menu">
      {/* Brand band */}
      <header
        className="px-5 pb-8 pt-10 sm:px-8"
        style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
      >
        <div className="mx-auto max-w-3xl">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] opacity-80">
              Order ahead · skip the queue
            </p>
            <Link
              to="/order/account"
              className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.25em] underline underline-offset-4"
              data-testid="account-link"
            >
              {customer ? `Hi, ${customer.name.split(" ")[0]}` : "Sign in"}
            </Link>
          </div>
          <h1 className="mt-2 font-display text-5xl uppercase leading-[0.9] tracking-tight sm:text-6xl" data-testid="shop-name">
            {catalog.data?.businessName ?? "Royal Bite Kitchen"}
          </h1>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs uppercase tracking-[0.15em] opacity-90">
            {catalog.data?.hours && <span>Open {catalog.data.hours}</span>}
            {(catalog.data?.prepNoticeMinutes ?? 0) > 0 && (
              <span>Ready in ~{catalog.data?.prepNoticeMinutes} min</span>
            )}
            {catalog.data?.businessPhone && <span>{catalog.data.businessPhone}</span>}
          </div>
        </div>
      </header>

      {/* Body states */}
      {catalog.isLoading && (
        <p className="px-5 py-16 text-center text-sm uppercase tracking-[0.25em]" style={{ color: SHOP.inkSoft }}>
          Loading the menu…
        </p>
      )}

      {catalog.data && !catalog.data.enabled && (
        <div className="px-5 py-20 text-center" data-testid="shop-closed">
          <p className="font-display text-4xl uppercase tracking-tight">Ordering is closed</p>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed" style={{ color: SHOP.inkSoft }}>
            We're not taking online orders right now.
            {catalog.data.businessPhone && (
              <>
                {" "}Call us on{" "}
                <a href={`tel:${catalog.data.businessPhone}`} className="font-semibold underline">
                  {catalog.data.businessPhone}
                </a>{" "}
                and we'll sort you out.
              </>
            )}
          </p>
        </div>
      )}

      {catalog.data?.enabled && cats.length > 0 && (
        <>
          {/* Category strip */}
          <nav
            className="royal-scroll sticky top-0 z-30 flex gap-0 overflow-x-auto bg-[color:var(--shop-cream)]"
            style={{ borderBottom: `1px solid ${SHOP.line}` }}
            data-testid="category-strip"
          >
            {cats.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  sectionRefs.current[c.id]?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
                className="whitespace-nowrap px-4 py-3 text-xs font-bold uppercase tracking-[0.15em] transition-colors"
                style={{
                  color: activeCat === c.id ? SHOP.cream : SHOP.ink,
                  background: activeCat === c.id ? SHOP.purple : "transparent",
                }}
                data-testid={`cat-tab-${c.id}`}
              >
                {c.name}
              </button>
            ))}
          </nav>

          <main className="mx-auto max-w-3xl pb-32">
            {cats.map((c) => (
              <section
                key={c.id}
                data-cat={c.id}
                ref={(el) => {
                  sectionRefs.current[c.id] = el;
                }}
                className="scroll-mt-12"
                data-testid={`cat-section-${c.id}`}
              >
                <h2
                  className="px-5 pb-3 pt-8 font-display text-3xl uppercase tracking-tight sm:px-5"
                  style={{ borderBottom: `1px solid ${SHOP.line}` }}
                >
                  {c.name}
                </h2>
                <div
                  className="grid grid-cols-2 sm:grid-cols-3"
                  style={{ gap: 1, background: SHOP.line, borderBottom: `1px solid ${SHOP.line}` }}
                >
                  {c.items.map((it, i) => (
                    <ItemCard key={it.id} item={it} index={i} onOpen={() => setOpenItem(it)} />
                  ))}
                </div>
              </section>
            ))}
          </main>
        </>
      )}

      {/* Cart bar */}
      {count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 px-4 pb-4" data-testid="cart-bar">
          <button
            type="button"
            onClick={() => navigate("/order/checkout")}
            className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-4 text-sm font-bold uppercase tracking-[0.2em]"
            style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
            data-testid="cart-bar-button"
          >
            <span className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" />
              {count} item{count === 1 ? "" : "s"}
            </span>
            <span data-testid="cart-bar-total">{formatShopNaira(total)}</span>
            <span>Checkout →</span>
          </button>
        </div>
      )}

      {/* Track existing order */}
      <footer className="px-5 pb-24 pt-10 text-center" style={{ color: SHOP.inkSoft }}>
        <Link to="/order/track" className="text-xs uppercase tracking-[0.25em] underline underline-offset-4" data-testid="track-link">
          Track an existing order
        </Link>
      </footer>

      {openItem && <ItemModal item={openItem} onClose={() => setOpenItem(null)} />}
    </div>
  );
}
