import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeft, Bike, Check, ChefHat, Home, PackageCheck, ReceiptText, Phone } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { NOISE_BG, SHOP, formatShopNaira } from "./shopTheme";

const LAST_ORDER_KEY = "rbk_shop_last_order";

/** Customer-facing steps; the kitchen track maps onto them. */
const STEPS_PICKUP = [
  { key: "placed", label: "Order received", icon: ReceiptText },
  { key: "preparing", label: "In the kitchen", icon: ChefHat },
  { key: "ready", label: "Ready for pickup", icon: PackageCheck },
] as const;

/** Own delivery adds the rider leg between "ready" and the handover. */
const STEPS_DELIVERY = [
  { key: "placed", label: "Order received", icon: ReceiptText },
  { key: "preparing", label: "In the kitchen", icon: ChefHat },
  { key: "delivering", label: "Rider on the way", icon: Bike },
  { key: "delivered", label: "Delivered to you", icon: Home },
] as const;

function stepIndex(status: string, fulfillment: string): number {
  if (fulfillment === "delivery") {
    switch (status) {
      case "placed":
        return 0;
      case "preparing":
        return 1;
      // ready → the rider is being assigned, treat as "on the way" pending
      case "ready":
      case "delivering":
        return 2;
      case "delivered":
      case "completed":
        return 4;
      default:
        return -1; // cancelled / served (never on a delivery ticket)
    }
  }
  switch (status) {
    case "placed":
      return 0;
    case "preparing":
      return 1;
    case "ready":
      return 2;
    case "served":
    case "completed":
      return 3;
    default:
      return -1; // cancelled
  }
}

export default function TrackPage() {
  const [params] = useSearchParams();
  const saved = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem(LAST_ORDER_KEY) ?? "null") as
        | { orderNo: string; phone: string }
        | null;
    } catch {
      return null;
    }
  }, []);

  const [orderNo, setOrderNo] = useState(params.get("no") ?? saved?.orderNo ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  const [lookup, setLookup] = useState<{ orderNo: string; phone: string } | null>(
    params.get("no") && saved?.phone
      ? { orderNo: params.get("no")!, phone: saved.phone }
      : null,
  );

  const query = trpc.webshop.trackOrder.useQuery(
    { orderNo: lookup?.orderNo ?? "", phone: lookup?.phone ?? "" },
    {
      enabled: Boolean(lookup),
      refetchInterval: 10_000,
      retry: false,
    },
  );

  // Keep the last successful lookup for convenience.
  useEffect(() => {
    if (query.data && lookup) {
      sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(lookup));
    }
  }, [query.data, lookup]);

  const data = query.data;
  const isDelivery = data?.fulfillment === "delivery";
  const steps = isDelivery ? STEPS_DELIVERY : STEPS_PICKUP;
  const idx = data ? stepIndex(data.status, data.fulfillment) : -1;
  const done = idx >= steps.length;

  return (
    <div className="min-h-screen bg-[color:var(--shop-cream)] text-[color:var(--shop-ink)]" data-testid="track-page">
      <header
        className="px-5 py-6"
        style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-4">
          <Link to="/order" aria-label="Back to menu" data-testid="track-back">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-3xl uppercase tracking-tight">Track your order</h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-16 pt-6">
        {/* Lookup form */}
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto]" data-testid="track-form">
          <div>
            <label htmlFor="tr-no" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
              Order number
            </label>
            <input
              id="tr-no"
              value={orderNo}
              onChange={(e) => setOrderNo(e.target.value.toUpperCase())}
              placeholder="ORD-000123"
              className="mt-1 w-full bg-transparent py-2.5 text-base outline-none placeholder:opacity-40"
              style={{ borderBottom: `1px solid ${SHOP.line}` }}
              data-testid="track-order-no"
            />
          </div>
          <div>
            <label htmlFor="tr-phone" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
              Phone number
            </label>
            <input
              id="tr-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0803 123 4567"
              inputMode="tel"
              className="mt-1 w-full bg-transparent py-2.5 text-base outline-none placeholder:opacity-40"
              style={{ borderBottom: `1px solid ${SHOP.line}` }}
              data-testid="track-phone"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              if (orderNo.trim() && phone.trim()) {
                setLookup({ orderNo: orderNo.trim(), phone: phone.trim() });
              }
            }}
            className="self-end px-6 py-3 text-xs font-bold uppercase tracking-[0.2em]"
            style={{ background: SHOP.ink, color: SHOP.cream }}
            data-testid="track-submit"
          >
            Track
          </button>
        </div>

        {query.isError && (
          <p className="mt-6 px-3 py-2.5 text-sm font-semibold" style={{ background: SHOP.orange, color: SHOP.cream }} data-testid="track-error">
            No order found for that order number and phone — check both and try again.
          </p>
        )}

        {query.isLoading && lookup && (
          <p className="mt-10 text-center text-sm uppercase tracking-[0.25em]" style={{ color: SHOP.inkSoft }}>
            Finding your order…
          </p>
        )}

        {data && (
          <div className="mt-10" data-testid="track-result">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-4xl uppercase tracking-tight" data-testid="track-order-label">
                {data.orderNo}
              </h2>
              <p className="text-xs uppercase tracking-[0.2em]" style={{ color: SHOP.inkSoft }}>
                {data.businessName}
              </p>
            </div>

            {data.status === "cancelled" ? (
              <div className="mt-8 px-4 py-5" style={{ border: `1px solid ${SHOP.line}` }} data-testid="track-cancelled">
                <p className="font-display text-2xl uppercase tracking-tight" style={{ color: SHOP.orange }}>
                  This order was cancelled
                </p>
                {data.cancelReason && (
                  <p className="mt-1 text-sm" style={{ color: SHOP.inkSoft }}>{data.cancelReason}</p>
                )}
                {data.businessPhone && (
                  <a
                    href={`tel:${data.businessPhone}`}
                    className="mt-3 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4"
                  >
                    <Phone className="h-4 w-4" /> Call us — {data.businessPhone}
                  </a>
                )}
              </div>
            ) : (
              <>
                {/* Status timeline */}
                <ol className="mt-8 space-y-0" data-testid="track-timeline">
                  {steps.map((s, i) => {
                    const reached = idx >= i;
                    const current = idx === i;
                    const Icon = s.icon;
                    return (
                      <li key={s.key} className="relative flex gap-4 pb-8" data-testid={`track-step-${s.key}`}>
                        {i < steps.length - 1 && (
                          <span
                            className="absolute left-[17px] top-9 h-full w-px"
                            style={{ background: reached && idx > i ? SHOP.purple : `${SHOP.ink}33` }}
                          />
                        )}
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center ${current && !done ? "shop-status-live" : ""}`}
                          style={{
                            border: `1px solid ${SHOP.line}`,
                            background: reached ? SHOP.purple : "transparent",
                            color: reached ? SHOP.cream : SHOP.ink,
                          }}
                        >
                          {idx > i ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                        </span>
                        <div className="pt-1.5">
                          <p className={`text-sm font-bold uppercase tracking-[0.15em] ${reached ? "" : "opacity-40"}`}>
                            {s.label}
                          </p>
                          {current && data.status === "placed" && data.prepNoticeMinutes > 0 && (
                            <p className="mt-0.5 text-xs" style={{ color: SHOP.inkSoft }}>
                              Usually ready in about {data.prepNoticeMinutes} minutes.
                            </p>
                          )}
                          {current && data.status === "ready" && !isDelivery && (
                            <p className="mt-0.5 text-xs font-semibold" style={{ color: SHOP.purpleDeep }}>
                              {data.paid
                                ? "Come to the counter — it's already paid."
                                : "Come to the counter — pay when you collect."}
                            </p>
                          )}
                          {current && (data.status === "ready" || data.status === "delivering") && isDelivery && (
                            <p className="mt-0.5 text-xs font-semibold" style={{ color: SHOP.purpleDeep }}>
                              {data.status === "ready"
                                ? "The rider is picking it up now."
                                : data.paid
                                  ? "The rider is on the way — it's already paid."
                                  : "The rider is on the way — pay when they arrive."}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {done && (
                  <p className="mt-2 font-display text-2xl uppercase tracking-tight" data-testid="track-done">
                    All done — enjoy your meal!
                  </p>
                )}

                {/* Delivery address + fee for own-rider orders */}
                {isDelivery && (
                  <div
                    className="mt-4 flex flex-wrap items-start gap-3 px-4 py-3 text-sm"
                    style={{ border: `1px solid ${SHOP.line}`, color: SHOP.inkSoft }}
                    data-testid="track-delivery-info"
                  >
                    <Bike className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold" style={{ color: SHOP.ink }}>
                        Delivery · {data.deliveryZone ?? "Own rider"}
                        {(data.deliveryFeeKobo ?? 0) > 0
                          ? ` · fee ${formatShopNaira(data.deliveryFeeKobo ?? 0)}`
                          : ""}
                      </p>
                      {data.deliveryAddress && (
                        <p className="mt-0.5 break-words">{data.deliveryAddress}</p>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Items */}
            <div className="mt-6" style={{ borderTop: `1px solid ${SHOP.line}` }} data-testid="track-items">
              {data.items.map((it, i) => (
                <div
                  key={i}
                  className="flex items-start justify-between gap-4 py-3"
                  style={{ borderBottom: `1px solid ${SHOP.line}` }}
                >
                  <div>
                    <p className="text-sm font-bold uppercase tracking-wide">
                      {it.quantity}× {it.name}
                    </p>
                    {it.modifiers.length > 0 && (
                      <p className="mt-0.5 text-xs" style={{ color: SHOP.inkSoft }}>
                        {it.modifiers.map((m) => m.option).join(", ")}
                      </p>
                    )}
                  </div>
                  <p className="text-sm font-extrabold">{formatShopNaira(it.lineTotalKobo)}</p>
                </div>
              ))}
              <div className="flex items-center justify-between pt-4">
                <p className="text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: SHOP.inkSoft }}>
                  {data.paid
                    ? "Total · paid online"
                    : isDelivery
                      ? "Total · pay when the rider arrives"
                      : "Total · pay at pickup"}
                </p>
                <p className="font-display text-3xl" data-testid="track-total">
                  {formatShopNaira(data.totalKobo)}
                </p>
              </div>
              {data.paid && (
                <p
                  className="mt-3 inline-block px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em]"
                  style={{ background: SHOP.purple, color: SHOP.cream }}
                  data-testid="track-paid"
                >
                  Paid online ✓
                </p>
              )}
            </div>

            {data.businessPhone && (
              <p className="mt-6 text-center text-xs" style={{ color: SHOP.inkSoft }}>
                Questions?{" "}
                <a href={`tel:${data.businessPhone}`} className="font-semibold underline underline-offset-4">
                  Call {data.businessPhone}
                </a>
              </p>
            )}
          </div>
        )}

        <p className="mt-12 text-center">
          <Link to="/order" className="text-xs uppercase tracking-[0.25em] underline underline-offset-4" style={{ color: SHOP.inkSoft }}>
            Back to the menu
          </Link>
        </p>
      </main>
    </div>
  );
}
