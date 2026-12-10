import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeft, Bike, Building2, Check, ChefHat, Copy, Home, Navigation, PackageCheck, ReceiptText, Phone, Timer } from "lucide-react";
import { etaRemainingMinutes, formatCountdown, formatDistance, formatEtaRange } from "@contracts/orders";
import { trpc } from "@/providers/trpc";
import { APP, formatShopNaira } from "./shopTheme";
import { TRANSFER_PAY_KEY } from "./CheckoutPage";
import LiveRiderMap from "./LiveRiderMap";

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

  // Ticking clock (v57) — the ETA banner counts down from the estimate
  // stored at order time; refreshes every 30s alongside the 10s data poll.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // ── Glovo-style live countdown (v58) ──
  // While the rider is on the road, the server computes remaining seconds
  // from their GPS position + device speed. We anchor that to the local
  // clock and tick once a second, re-anchoring on every fresh poll so the
  // countdown self-corrects instead of drifting.
  const tracking = data?.tracking ?? null;
  const liveCountdown = Boolean(tracking && data?.status === "delivering");
  const [anchor, setAnchor] = useState<{ seconds: number; at: number } | null>(null);
  const [nowFast, setNowFast] = useState(() => Date.now());
  useEffect(() => {
    if (!tracking || tracking.etaSeconds === null) {
      setAnchor(null);
      return;
    }
    setAnchor({ seconds: tracking.etaSeconds, at: Date.now() });
    // tracking.at changes on every fresh rider fix — that's our re-anchor signal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracking?.at, tracking?.distanceMeters]);
  useEffect(() => {
    if (!liveCountdown) return;
    const t = setInterval(() => setNowFast(Date.now()), 1_000);
    return () => clearInterval(t);
  }, [liveCountdown]);
  const liveRemaining =
    liveCountdown && anchor
      ? Math.max(0, Math.round(anchor.seconds - (nowFast - anchor.at) / 1000))
      : null;

  const activeEta = useMemo(() => {
    if (!data || data.etaMinutes === null || data.status === "cancelled") return null;
    const terminal =
      data.status === "delivered" || data.status === "completed" || data.status === "served";
    if (terminal) return null;
    return { remaining: etaRemainingMinutes(data.etaMinutes, data.placedAt, nowMs) };
  }, [data, nowMs]);

  const etaHeadline =
    activeEta === null
      ? null
      : activeEta.remaining > 0
        ? `About ${formatEtaRange(activeEta.remaining)} to go`
        : isDelivery
          ? "Arriving any moment now"
          : "Ready any moment now";

  // Bank-transfer hand-off from checkout (v49): show where to send the money
  // until the payment is confirmed. Clears once the order is paid.
  const [copiedAccount, setCopiedAccount] = useState(false);
  const transferPay = useMemo(() => {
    if (params.get("pay") !== "transfer") return null;
    try {
      const raw = sessionStorage.getItem(TRANSFER_PAY_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        orderNo: string;
        totalKobo: number;
        bankName: string;
        accountNumber: string;
        accountName: string;
      };
      return data && parsed.orderNo === data.orderNo && !data.paid ? parsed : null;
    } catch {
      return null;
    }
  }, [params, data]);

  return (
    <div className="min-h-screen" style={{ background: APP.cream, color: APP.ink }} data-testid="track-page">
      <header className="sticky top-0 z-20" style={{ background: APP.night, color: APP.cream }}>
        <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-5 py-4 md:px-8">
          <Link to="/order" aria-label="Back to menu" data-testid="track-back">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-2xl">Track your order</h1>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 pb-16 pt-5 md:px-8">
        {/* Lookup form */}
        <div
          className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)] md:p-6"
          data-testid="track-form"
        >
          <div className="space-y-3 sm:grid sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:gap-3 sm:space-y-0">
            <div>
              <label htmlFor="tr-no" className="text-[11px] font-bold uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                Order number
              </label>
              <input
                id="tr-no"
                value={orderNo}
                onChange={(e) => setOrderNo(e.target.value.toUpperCase())}
                placeholder="ORD-000123"
                className="mt-1 w-full rounded-xl px-4 py-3 text-sm outline-none placeholder:opacity-40"
                style={{ background: APP.cream }}
                data-testid="track-order-no"
              />
            </div>
            <div>
              <label htmlFor="tr-phone" className="text-[11px] font-bold uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                Phone number
              </label>
              <input
                id="tr-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0803 123 4567"
                inputMode="tel"
                className="mt-1 w-full rounded-xl px-4 py-3 text-sm outline-none placeholder:opacity-40"
                style={{ background: APP.cream }}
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
              className="w-full rounded-full px-8 py-3 text-xs font-bold uppercase tracking-[0.18em] text-white"
              style={{ background: APP.purple }}
              data-testid="track-submit"
            >
              Track
            </button>
          </div>
        </div>

        {query.isError && (
          <p className="mt-4 rounded-xl px-3 py-2.5 text-sm font-semibold text-white" style={{ background: APP.orange }} data-testid="track-error">
            No order found for that order number and phone — check both and try again.
          </p>
        )}

        {query.isLoading && lookup && (
          <p className="mt-10 text-center text-sm" style={{ color: APP.inkSoft }}>
            Finding your order…
          </p>
        )}

        {data && (
          <div className="mt-6" data-testid="track-result">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-3xl" style={{ color: APP.night }} data-testid="track-order-label">
                {data.orderNo}
              </h2>
              <p className="text-xs" style={{ color: APP.inkSoft }}>
                {data.businessName}
              </p>
            </div>

            {/* Bank-transfer payment instructions (v49) */}
            {transferPay && (
              <div
                className="mt-4 rounded-2xl p-4 md:p-5"
                style={{ background: APP.nightSoft, color: APP.cream }}
                data-testid="track-transfer"
              >
                <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: APP.gold }}>
                  <Building2 className="h-4 w-4" />
                  Pay by bank transfer
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-2xl">{formatShopNaira(transferPay.totalKobo)}</p>
                    <p className="mt-1 text-lg font-bold tracking-wide" data-testid="track-transfer-account">
                      {transferPay.accountNumber}
                    </p>
                    <p className="mt-0.5 text-xs opacity-80">
                      {transferPay.bankName} · {transferPay.accountName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(transferPay.accountNumber);
                      setCopiedAccount(true);
                      setTimeout(() => setCopiedAccount(false), 2000);
                    }}
                    className="flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold"
                    style={{ background: APP.orange, color: "#fff" }}
                    data-testid="track-transfer-copy"
                  >
                    {copiedAccount ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedAccount ? "Copied" : "Copy account number"}
                  </button>
                </div>
                <p className="mt-3 text-[11px] leading-relaxed opacity-75">
                  Use your phone number as the transfer narration. We'll confirm your payment
                  and start cooking — this page updates on its own.
                </p>
              </div>
            )}

            {/* ETA countdown (v57) — a friendly range that ticks down;
                hidden while the live rider countdown (v58) is running */}
            {activeEta && etaHeadline && !liveCountdown && (
              <div
                className="mt-4 flex items-center gap-3 rounded-2xl p-4 text-white md:p-5"
                style={{ background: APP.purple }}
                data-testid="track-eta"
              >
                <Timer className="h-7 w-7 shrink-0" />
                <div className="min-w-0">
                  <p className="font-display text-xl leading-tight" data-testid="track-eta-headline">
                    {etaHeadline}
                  </p>
                  <p className="mt-0.5 text-[11px] opacity-80">
                    Estimated {isDelivery ? "delivery" : "pickup"} window:{" "}
                    {formatEtaRange(data.etaMinutes ?? 5)} from order time · ordered at{" "}
                    {new Date(data.placedAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </div>
            )}

            {/* Live rider map (v57) — appears once the rider is on the road */}
            {isDelivery && (data.status === "ready" || data.status === "delivering") && (
              <div
                className="mt-4 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)] md:p-5"
                data-testid="track-live"
              >
                <div className="flex items-center justify-between gap-2">
                  <p
                    className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em]"
                    style={{ color: APP.inkSoft }}
                  >
                    <Navigation className="h-4 w-4" style={{ color: APP.purple }} />
                    Live rider tracking
                  </p>
                  {data.rider?.at && (
                    <p className="text-[11px]" style={{ color: APP.inkSoft }} data-testid="track-live-updated">
                      Updated{" "}
                      {Math.max(0, Math.round((nowMs - new Date(data.rider.at).getTime()) / 1000))}s ago
                    </p>
                  )}
                </div>
                {data.riderName && (
                  <p className="mt-1.5 text-sm font-semibold" style={{ color: APP.night }} data-testid="track-rider-name">
                    {data.riderName} is{" "}
                    {data.status === "delivering" ? "on the way to you" : "collecting your order"}
                  </p>
                )}

                {/* Live arrival countdown — computed from the rider's speed */}
                {liveCountdown && (
                  <div
                    className="mt-3 rounded-2xl p-4 text-white md:p-5"
                    style={{ background: APP.purple }}
                    data-testid="track-countdown"
                  >
                    {liveRemaining !== null && liveRemaining > 0 ? (
                      <>
                        <p className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-80">
                          Arriving in
                        </p>
                        <p
                          className="mt-1 font-display text-5xl leading-none tabular-nums"
                          data-testid="track-countdown-clock"
                        >
                          {formatCountdown(liveRemaining)}
                        </p>
                      </>
                    ) : (
                      <p className="font-display text-2xl" data-testid="track-countdown-clock">
                        Arriving now — please come out
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] opacity-85">
                      {tracking?.distanceMeters != null && (
                        <span data-testid="track-countdown-distance">
                          {formatDistance(tracking.distanceMeters)} away
                        </span>
                      )}
                      {tracking?.speedMs != null && tracking.speedMs >= 1 && (
                        <span data-testid="track-countdown-speed">
                          rider at {Math.round(tracking.speedMs * 3.6)} km/h
                        </span>
                      )}
                      <span>updates live as the rider moves</span>
                    </div>
                  </div>
                )}

                <div className="mt-3">
                  {data.rider ? (
                    <LiveRiderMap rider={data.rider} destination={data.destination} />
                  ) : (
                    <p
                      className="rounded-xl px-4 py-3 text-xs leading-relaxed"
                      style={{ background: APP.cream, color: APP.inkSoft }}
                      data-testid="track-live-waiting"
                    >
                      The rider&apos;s live position will appear on a map here as soon as their
                      phone starts sharing GPS — this page updates on its own.
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="lg:grid lg:grid-cols-2 lg:gap-6">
              <div>
            {data.status === "cancelled" ? (
              <div className="mt-6 rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgba(36,16,51,0.06)]" data-testid="track-cancelled">
                <p className="font-display text-xl" style={{ color: APP.orange }}>
                  This order was cancelled
                </p>
                {data.cancelReason && (
                  <p className="mt-1 text-sm" style={{ color: APP.inkSoft }}>{data.cancelReason}</p>
                )}
                {data.businessPhone && (
                  <a
                    href={`tel:${data.businessPhone}`}
                    className="mt-3 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4"
                    style={{ color: APP.purple }}
                  >
                    <Phone className="h-4 w-4" /> Call us — {data.businessPhone}
                  </a>
                )}
              </div>
            ) : (
              <>
                {/* Status timeline */}
                <ol className="mt-6 space-y-0" data-testid="track-timeline">
                  {steps.map((s, i) => {
                    const reached = idx >= i;
                    const current = idx === i;
                    const Icon = s.icon;
                    return (
                      <li key={s.key} className="relative flex gap-4 pb-8" data-testid={`track-step-${s.key}`}>
                        {i < steps.length - 1 && (
                          <span
                            className="absolute left-[17px] top-9 h-full w-px"
                            style={{ background: reached && idx > i ? APP.purple : `${APP.ink}22` }}
                          />
                        )}
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${current && !done ? "shop-status-live" : ""}`}
                          style={{
                            background: reached ? APP.purple : "#fff",
                            color: reached ? "#fff" : APP.ink,
                            boxShadow: "0 2px 8px rgba(36,16,51,0.08)",
                          }}
                        >
                          {idx > i ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                        </span>
                        <div className="pt-1.5">
                          <p className={`text-sm font-bold ${reached ? "" : "opacity-40"}`} style={{ color: APP.night }}>
                            {s.label}
                          </p>
                          {current && data.status === "placed" && data.prepNoticeMinutes > 0 && (
                            <p className="mt-0.5 text-xs" style={{ color: APP.inkSoft }}>
                              Usually ready in about {data.prepNoticeMinutes} minutes.
                            </p>
                          )}
                          {current && data.status === "ready" && !isDelivery && (
                            <p className="mt-0.5 text-xs font-semibold" style={{ color: APP.purple }}>
                              {data.paid
                                ? "Come to the counter — it's already paid."
                                : "Come to the counter — pay when you collect."}
                            </p>
                          )}
                          {current && (data.status === "ready" || data.status === "delivering") && isDelivery && (
                            <p className="mt-0.5 text-xs font-semibold" style={{ color: APP.purple }}>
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
                  <p className="mt-2 font-display text-xl" style={{ color: APP.night }} data-testid="track-done">
                    All done — enjoy your meal!
                  </p>
                )}
              </>
            )}
              </div>

              <div>
                {/* Delivery address + fee for own-rider orders */}
                {isDelivery && data.status !== "cancelled" && (
                  <div
                    className="mt-6 flex items-start gap-3 rounded-2xl bg-white p-4 text-sm shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
                    style={{ color: APP.inkSoft }}
                    data-testid="track-delivery-info"
                  >
                    <Bike className="mt-0.5 h-4 w-4 shrink-0" style={{ color: APP.purple }} />
                    <div className="min-w-0">
                      <p className="font-semibold" style={{ color: APP.night }}>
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

            {/* Items */}
            <div
              className="mt-6 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
              data-testid="track-items"
            >
              {data.items.map((it, i) => (
                <div
                  key={i}
                  className="flex items-start justify-between gap-4 py-2.5 first:pt-0"
                  style={{ borderBottom: i < data.items.length - 1 ? `1px solid ${APP.cream}` : "none" }}
                >
                  <div>
                    <p className="text-sm font-bold" style={{ color: APP.night }}>
                      {it.quantity}× {it.name}
                    </p>
                    {it.modifiers.length > 0 && (
                      <p className="mt-0.5 text-xs" style={{ color: APP.inkSoft }}>
                        {it.modifiers.map((m) => m.option).join(", ")}
                      </p>
                    )}
                  </div>
                  <p className="text-sm font-bold" style={{ color: APP.purple }}>{formatShopNaira(it.lineTotalKobo)}</p>
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t pt-3" style={{ borderColor: APP.cream }}>
                <p className="min-w-0 max-w-[55%] text-xs font-bold uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                  {data.paid
                    ? "Total · paid"
                    : transferPay
                      ? "Total · bank transfer"
                      : isDelivery
                        ? "Total · pay when the rider arrives"
                        : "Total · pay at pickup"}
                </p>
                <p className="shrink-0 text-right font-display text-2xl" style={{ color: APP.night }} data-testid="track-total">
                  {formatShopNaira(data.totalKobo)}
                </p>
              </div>
              {data.paid && (
                <p
                  className="mt-3 inline-block rounded-full px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-white"
                  style={{ background: APP.purple }}
                  data-testid="track-paid"
                >
                  Paid online ✓
                </p>
              )}
            </div>
              </div>
            </div>

            {data.businessPhone && (
              <p className="mt-6 text-center text-xs" style={{ color: APP.inkSoft }}>
                Questions?{" "}
                <a href={`tel:${data.businessPhone}`} className="font-semibold underline underline-offset-4" style={{ color: APP.purple }}>
                  Call {data.businessPhone}
                </a>
              </p>
            )}
          </div>
        )}

        <p className="mt-10 text-center">
          <Link to="/order" className="text-xs font-semibold" style={{ color: APP.inkSoft }}>
            Back to the menu
          </Link>
        </p>
      </main>
    </div>
  );
}
