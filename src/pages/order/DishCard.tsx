import { Heart, Plus } from "lucide-react";
import { APP, formatShopNaira } from "./shopTheme";
import { useFavorites } from "./favorites";

export interface ShopOption {
  id: number;
  name: string;
  priceDeltaKobo: number;
}
export interface ShopGroup {
  name: string;
  required: boolean;
  options: ShopOption[];
}
export interface ShopItem {
  id: number;
  name: string;
  priceKobo: number;
  imageUrl: string | null;
  description?: string | null;
  modifierGroups?: ShopGroup[];
}

/** Appetite placeholder while a dish photo is missing — never a blank box. */
export function DishImage({
  item,
  className,
}: {
  item: ShopItem;
  className?: string;
}) {
  if (item.imageUrl) {
    return (
      <img
        src={item.imageUrl}
        alt={item.name}
        loading="lazy"
        className={className}
        style={{ objectFit: "cover" }}
      />
    );
  }
  return (
    <div
      className={className}
      style={{
        background: `linear-gradient(135deg, ${APP.nightSoft}, ${APP.purple})`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: APP.gold,
        fontFamily: "var(--font-display, serif)",
        fontSize: 34,
      }}
      aria-label={item.name}
    >
      {item.name.charAt(0)}
    </div>
  );
}

/** Photo dish card — tap opens the detail sheet; "+" quick-adds. */
export function DishCard({
  item,
  onOpen,
  testid,
}: {
  item: ShopItem;
  onOpen: (item: ShopItem) => void;
  testid?: string;
}) {
  const [, favs] = useFavorites();
  const loved = favs.has(item.id);
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="relative h-full w-full min-w-0 overflow-hidden rounded-2xl bg-white text-left shadow-[0_2px_10px_rgba(36,16,51,0.08)]"
      data-testid={testid ?? `dish-${item.id}`}
    >
      <span
        role="button"
        tabIndex={0}
        aria-label={loved ? `Remove ${item.name} from favorites` : `Save ${item.name} to favorites`}
        onClick={(e) => {
          e.stopPropagation();
          favs.toggle(item.id);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.stopPropagation();
            favs.toggle(item.id);
          }
        }}
        className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow-md transition-transform active:scale-90"
        data-testid={`fav-${item.id}`}
      >
        <Heart
          className="h-4 w-4"
          style={{ color: APP.orange }}
          fill={loved ? APP.orange : "none"}
        />
      </span>
      <DishImage item={item} className="h-36 w-full sm:h-44" />
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{item.name}</p>
            <p className="mt-0.5 text-sm font-bold" style={{ color: APP.purple }}>
              {formatShopNaira(item.priceKobo)}
            </p>
          </div>
          <span
            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white"
            style={{ background: APP.orange }}
            aria-label={`Add ${item.name}`}
          >
            <Plus className="h-4 w-4" />
          </span>
        </div>
      </div>
    </button>
  );
}
