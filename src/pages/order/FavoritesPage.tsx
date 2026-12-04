import { useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { Link } from "react-router";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../api/router";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { DishCard, type ShopItem } from "./DishCard";
import DishSheet from "./DishSheet";
import { useCart } from "./cart";
import { useFavorites } from "./favorites";
import { APP } from "./shopTheme";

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

/**
 * Favorites (v49) — every dish the customer hearted, rendered as normal
 * dish cards so they can tap straight into the dish sheet and order.
 */
export default function FavoritesPage() {
  const [favIds] = useFavorites();
  const [cart, setCart] = useCart();
  const [openItem, setOpenItem] = useState<ShopItem | null>(null);
  const catalog = trpc.webshop.catalog.useQuery(undefined, { staleTime: 60_000 });

  const items = useMemo(() => {
    const all = (catalog.data?.categories ?? []).flatMap((c) => c.items.map(toShopItem));
    return all.filter((i) => favIds.includes(i.id));
  }, [catalog.data, favIds]);

  return (
    <AppShell title="Favorites" backTo="/order/account" backLabel="Account">
      <div className="mx-auto max-w-[1440px] px-5 pt-6 md:px-8" data-testid="favorites-page">
        <div
          className="flex items-center gap-3 rounded-2xl px-5 py-4"
          style={{ background: APP.night, color: APP.cream }}
        >
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ background: APP.nightSoft, border: `1px solid ${APP.nightLine}` }}
          >
            <Heart className="h-5 w-5" style={{ color: APP.orange }} fill={APP.orange} />
          </span>
          <div>
            <h1 className="font-display text-2xl">Your favorites</h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-70">
              {items.length} {items.length === 1 ? "dish" : "dishes"} saved
            </p>
          </div>
        </div>

        {catalog.isLoading ? (
          <p className="mt-10 text-center text-sm" style={{ color: APP.inkSoft }}>
            Loading your favorites…
          </p>
        ) : items.length === 0 ? (
          <div
            className="mt-6 rounded-2xl border-2 border-dashed px-6 py-14 text-center"
            style={{ borderColor: APP.nightLine, background: "#fff" }}
            data-testid="favorites-empty"
          >
            <Heart className="mx-auto h-8 w-8" style={{ color: APP.inkSoft }} />
            <p className="mt-3 text-sm font-bold" style={{ color: APP.night }}>
              No favorites yet
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed" style={{ color: APP.inkSoft }}>
              Tap the heart on any dish and it will wait for you here.
            </p>
            <Link
              to="/order"
              className="mt-5 inline-block rounded-full px-6 py-3 text-sm font-bold text-white"
              style={{ background: APP.purple }}
              data-testid="favorites-browse"
            >
              Browse the menu
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {items.map((item) => (
              <div key={item.id} className="min-w-0">
                <DishCard item={item} onOpen={setOpenItem} />
              </div>
            ))}
          </div>
        )}
      </div>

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
