/**
 * Royal Bite Kitchen — customer-facing ordering theme ("the shop").
 *
 * The staff app is dark; the shop is its bright counterpart: warm cream
 * paper, near-black ink, the same royal purple as the brand mark, and a
 * saturated orange reserved for appetite accents. Sharp corners and a 1px
 * ink grid keep it in the same brutalist family as the POS.
 */

export const SHOP = {
  cream: "#F8EBDA",
  creamSoft: "#FDF4E7",
  ink: "#141313",
  inkSoft: "#4A4440",
  purple: "#9333EA",
  purpleDeep: "#6607A5",
  orange: "#EB6325",
  line: "#141313",
} as const;

/** Customer app shell palette — the deep royal night of the brand mark. */
export const APP = {
  night: "#241033",
  nightSoft: "#341A55",
  nightLine: "#46236B",
  cream: "#F8EBDA",
  creamCard: "#FFFFFF",
  ink: "#141313",
  inkSoft: "#6B5F56",
  purple: "#6607A5",
  purpleBright: "#9333EA",
  orange: "#EB6325",
  gold: "#F5A623",
} as const;

/** Subtle paper grain for the purple bands (keeps them from looking flat). */
export const NOISE_BG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.16'/%3E%3C/svg%3E\")";

export function formatShopNaira(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
}

/** Shared class fragments */
export const shopHeading =
  "font-display uppercase tracking-tight text-[color:var(--shop-ink)]";
