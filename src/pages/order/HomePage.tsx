import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {
  Bike,
  Clock,
  Flame,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../api/router";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { DishCard, DishImage, type ShopItem } from "./DishCard";
import DishSheet from "./DishSheet";
import { useCart } from "./cart";
import { APP, formatShopNaira } from "./shopTheme";

type Catalog = inferRouterOutputs<AppRouter>["webshop"]["catalog"];
type CatalogItem = Catalog["categories"][number]["items"][number];

function toShopItem(item: CatalogItem): ShopItem {
  return {
    id: item.id,
    name: item.name,
    priceKobo: item.priceKobo,
    imageUrl: item.imageUrl,
    description: item.description,
    modifierGroups: item.modifierGroups.map((g) => ({
      name: g.name,
      required: g.required,
      options: g.options.map((o) => ({
        id: o.id,
        name: o.name,
        priceDeltaKobo: o.priceDeltaKobo,
      })),
    })),
  };
}

/** Home — hero, search, chips, featured row, category sections, info strip. */
export default function HomePage() {
  const navigate = useNavigate();
  const catalog = trpc.webshop.catalog.useQuery();
  const [cart, setCart] = useCart();
  const [query, setQuery] = useState("");
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [openItem, setOpenItem] = useState<ShopItem | null>(null);

  const data = catalog.data;
  const categories = data?.categories ?? [];

  const popular = useMemo(() => {
    const all = categories.flatMap((c) => c.items.map(toShopItem));
    return all.slice(0, 6);
  }, [categories]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return categories
      .flatMap((c) => c.items.map(toShopItem))
      .filter((i) => i.name.toLowerCase().includes(q));
  }, [categories, query]);

  const visibleCats = useMemo(
    () =>
      activeCat
        ? categories.filter((c) => c.name === activeCat)
        : categories,
    [categories, activeCat],
  );

  const firstZone = data?.delivery.zones[0];
  const deliveryNote =
    data?.deliveryEnabled && firstZone
      ? `Delivery from ${formatShopNaira(firstZone.feeKobo)} · ${firstZone.name}`
      : data?.pickupEnabled
        ? "Pickup available at the kitchen"
        : null;

  return (
    <AppShell>
      {/* Hero */}
      <section
        className="relative overflow-hidden"
        style={{ background: APP.night }}
        data-testid="home-hero"
      >
        <img
          src="/dishes/hero.png"
          alt="Royal Bite Kitchen spread"
          className="absolute inset-0 h-full w-full object-cover opacity-60"
        />
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, rgba(36,16,51,0.55) 0%, rgba(36,16,51,0.92) 100%)`,
          }}
        />
        <div className="relative px-5 pb-7 pt-8">
          <p
            className="text-[11px] font-semibold uppercase tracking-[0.3em]"
            style={{ color: APP.gold }}
          >
            Kitchen · Abuja
          </p>
          <h1
            className="mt-2 font-display text-4xl leading-[1.05]"
            style={{ color: APP.cream }}
          >
            Hungry? Royal Bite
            <br />
            is served hot.
          </h1>
          {deliveryNote && (
            <p className="mt-3 flex items-center gap-1.5 text-xs" style={{ color: APP.cream }}>
              <Bike className="h-3.5 w-3.5" style={{ color: APP.orange }} />
              {deliveryNote}
            </p>
          )}
          {/* Search pill */}
          <div
            className="mt-5 flex items-center gap-2 rounded-full bg-white px-4 py-3 shadow-lg"
            data-testid="home-search"
          >
            <Search className="h-4 w-4 shrink-0" style={{ color: APP.inkSoft }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search jollof, swallow, drinks…"
              className="w-full bg-transparent text-sm outline-none placeholder:text-neutral-400"
              data-testid="home-search-input"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search">
                <X className="h-4 w-4" style={{ color: APP.inkSoft }} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Promo ticker */}
      <div
        className="overflow-hidden py-2 text-center text-xs font-bold uppercase tracking-[0.18em]"
        style={{ background: APP.orange, color: "#fff" }}
        data-testid="home-ticker"
      >
        Fresh from the fire · Prep ~{data?.prepNoticeMinutes ?? 20} min · Pay on
        delivery or online
      </div>

      {/* Ordering closed notice */}
      {data && !data.enabled && (
        <div className="px-5 pt-6" data-testid="ordering-closed">
          <div
            className="rounded-2xl p-4 text-sm"
            style={{ background: "#fff", border: `1px solid ${APP.nightLine}` }}
          >
            <p className="font-bold" style={{ color: APP.night }}>
              Ordering is closed right now
            </p>
            <p className="mt-1" style={{ color: APP.inkSoft }}>
              The kitchen isn't taking online orders at the moment — check back
              soon or call us.
            </p>
          </div>
        </div>
      )}

      {/* Search results */}
      {results ? (
        <section className="px-5 pt-6" data-testid="home-results">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-xl" style={{ color: APP.night }}>
              {results.length} result{results.length === 1 ? "" : "s"} for “{query}”
            </h2>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-xs font-semibold"
              style={{ color: APP.purple }}
            >
              Clear
            </button>
          </div>
          {results.length === 0 ? (
            <p className="text-sm" style={{ color: APP.inkSoft }}>
              Nothing on the menu matches that — try “rice”, “swallow” or “chicken”.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {results.map((item) => (
                <DishCard key={item.id} item={item} onOpen={setOpenItem} />
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Category chips */}
          {categories.length > 0 && (
            <div
              className="flex gap-2 overflow-x-auto px-5 pt-5 [scrollbar-width:none]"
              data-testid="home-chips"
            >
              <button
                type="button"
                onClick={() => setActiveCat(null)}
                className="shrink-0 rounded-full px-4 py-2 text-xs font-bold"
                style={{
                  background: activeCat === null ? APP.purple : "#fff",
                  color: activeCat === null ? "#fff" : APP.ink,
                  border: `1px solid ${activeCat === null ? APP.purple : APP.cream}`,
                }}
                data-testid="chip-all"
              >
                All
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    setActiveCat(activeCat === c.name ? null : c.name)
                  }
                  className="shrink-0 rounded-full px-4 py-2 text-xs font-bold"
                  style={{
                    background: activeCat === c.name ? APP.purple : "#fff",
                    color: activeCat === c.name ? "#fff" : APP.ink,
                    border: `1px solid ${activeCat === c.name ? APP.purple : APP.cream}`,
                  }}
                  data-testid={`chip-${c.name.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}

          {/* Featured row */}
          {!activeCat && popular.length > 0 && (
            <section className="pt-6" data-testid="home-featured">
              <div className="mb-3 flex items-center gap-2 px-5">
                <Flame className="h-4 w-4" style={{ color: APP.orange }} />
                <h2 className="font-display text-xl" style={{ color: APP.night }}>
                  Popular right now
                </h2>
              </div>
              <div className="flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                {popular.map((item) => (
                  <div key={item.id} className="w-40 shrink-0">
                    <DishCard item={item} onOpen={setOpenItem} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Category sections */}
          {visibleCats.map((cat) => (
            <section
              key={cat.id}
              className="px-5 pt-7"
              data-testid={`section-${cat.name.toLowerCase().replace(/\s+/g, "-")}`}
            >
              <div className="mb-3 flex items-end justify-between">
                <h2 className="font-display text-2xl" style={{ color: APP.night }}>
                  {cat.name}
                </h2>
                <span className="text-xs" style={{ color: APP.inkSoft }}>
                  {cat.items.length} dish{cat.items.length === 1 ? "" : "es"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {cat.items.map((item) => {
                  const shopItem = toShopItem(item);
                  return (
                    <DishCard
                      key={item.id}
                      item={shopItem}
                      onOpen={setOpenItem}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}

      {/* Info strip */}
      <section className="px-5 pt-8" data-testid="home-info">
        <div
          className="rounded-2xl p-4"
          style={{ background: APP.nightSoft, color: APP.cream }}
        >
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-4 w-4 shrink-0" style={{ color: APP.gold }} />
            <div className="text-xs leading-relaxed">
              <p className="font-bold uppercase tracking-[0.15em]">Opening hours</p>
              <p className="mt-1 opacity-80">{data?.hours ?? "Open every day"}</p>
            </div>
          </div>
          {data?.businessAddress && (
            <div className="mt-3 flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: APP.gold }} />
              <p className="text-xs opacity-80">{data.businessAddress}</p>
            </div>
          )}
          {data?.businessPhone && (
            <div className="mt-3 flex items-start gap-3">
              <Phone className="mt-0.5 h-4 w-4 shrink-0" style={{ color: APP.gold }} />
              <a
                href={`tel:${data.businessPhone}`}
                className="text-xs font-semibold underline-offset-2 hover:underline"
              >
                {data.businessPhone}
              </a>
            </div>
          )}
        </div>

        {/* Floating cart shortcut */}
        <button
          type="button"
          onClick={() => navigate("/order/cart")}
          className="mx-auto mt-6 flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold text-white shadow-lg"
          style={{ background: APP.purple }}
          data-testid="home-view-cart"
        >
          <ShoppingBag className="h-4 w-4" />
          View cart & checkout
        </button>
      </section>

      {/* Loading skeleton */}
      {catalog.isLoading && (
        <div className="px-5 pt-6" data-testid="home-loading">
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="overflow-hidden rounded-2xl bg-white">
                <div className="h-36 w-full animate-pulse bg-neutral-200" />
                <div className="space-y-2 p-3">
                  <div className="h-3 w-2/3 animate-pulse rounded bg-neutral-200" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-neutral-200" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {openItem && (
        <DishSheet
          item={openItem}
          cart={cart}
          setCart={setCart}
          onClose={() => setOpenItem(null)}
        />
      )}
    </AppShell>
  );
}

export { DishImage };
