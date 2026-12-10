import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  Bike,
  Check,
  ChefHat,
  CircleDollarSign,
  Clock3,
  Hand,
  ImageIcon,
  Landmark,
  MapPin,
  Plug,
  Plus,
  Printer,
  RefreshCw,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/lib/auth";
import { usePerms } from "@/lib/perms";
import { printerManager, usePrinter } from "@/lib/printing/printer";
import { formatNaira } from "@contracts/money";
import {
  ACTIVE_ORDER_STATUSES,
  formatEtaRange,
  nextOrderStep,
  ORDER_ELAPSED_LATE_MIN,
  ORDER_ELAPSED_WARN_MIN,
  ORDER_STATUS_LABEL,
  RIDER_OFFER_LABEL,
  type OrderAdvanceStep,
  type OrderStatus,
} from "@contracts/orders";
import { ORDER_SOURCE_LABEL } from "@contracts/partners";
import { ORDER_SETTLEMENT_LABEL } from "@contracts/settlements";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../api/router";
import { NewOrderModal } from "./orders/NewOrderModal";
import { PartnersModal } from "./orders/PartnersModal";

type BoardOrder = inferRouterOutputs<AppRouter>["orders"]["list"][number];

type Filter = "active" | "all" | "delivery" | OrderStatus;

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "active", label: "Kitchen board" },
  { key: "delivery", label: "Delivery" },
  { key: "placed", label: "Placed" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready" },
  { key: "delivering", label: "On the way" },
  { key: "delivered", label: "Delivered" },
  { key: "served", label: "Served" },
  { key: "completed", label: "Done" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
];

/** Two-tone kitchen beep for newly arrived delivery orders (WebAudio). */
function beepNewOrder() {
  try {
    const Ctx = window.AudioContext;
    const ctx = new Ctx();
    const play = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = "square";
      gain.gain.setValueAtTime(0.08, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur);
    };
    play(880, 0, 0.15);
    play(1174, 0.18, 0.25);
    setTimeout(() => ctx.close(), 800);
  } catch {
    /* audio blocked until a user gesture — silent skip */
  }
}

/**
 * Base kitchen columns. "delivering"/"delivered" are appended at render
 * time when rider work is on the board, so the board stays compact when
 * there is no own-delivery traffic.
 */
const BOARD_COLUMNS_BASE: OrderStatus[] = ["placed", "preparing", "ready"];
const BOARD_COLUMNS_RIDER: OrderStatus[] = ["delivering", "delivered"];
const BOARD_COLUMNS_END: OrderStatus = "served";

function elapsedMinutes(createdAt: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 60000));
}

function formatElapsed(min: number): string {
  if (min < 60) return `${min}m`;
  return `${Math.floor(min / 60)}h ${min % 60}m`;
}

export default function OrdersPage() {
  const navigate = useNavigate();
  const { settings: printerSettings, direct } = usePrinter();
  const { has } = usePerms();
  const { user } = useAuth();
  const canManageOrders = has("orders", "manage");
  const canPay = has("pos", "manage");
  const canSeePartners = has("partners", "view");
  const isRider = user?.role === "rider";

  const [filter, setFilter] = useState<Filter>("active");
  const [newOpen, setNewOpen] = useState(false);
  const [partnersOpen, setPartnersOpen] = useState(false);
  const [cancelling, setCancelling] = useState<BoardOrder | null>(null);
  const [printHint, setPrintHint] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Elapsed timers tick without waiting for the next poll.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const query = trpc.orders.list.useQuery(
    filter === "delivery"
      ? { status: "active", source: "delivery" }
      : { status: filter },
    { refetchInterval: 15_000 },
  );
  const utils = trpc.useUtils();
  const advance = trpc.orders.advance.useMutation({
    onSuccess: () => utils.orders.list.invalidate(),
  });
  const cancel = trpc.orders.cancel.useMutation({
    onSuccess: () => {
      utils.orders.list.invalidate();
      setCancelling(null);
    },
  });
  const claimPrinted = trpc.orders.markTicketsPrinted.useMutation();
  const riderAdvance = trpc.orders.riderAdvance.useMutation({
    onSuccess: () => utils.orders.list.invalidate(),
  });
  const assignRider = trpc.orders.assignRider.useMutation({
    onSuccess: () => utils.orders.list.invalidate(),
  });
  // v57 dispatch handshake: riders request, staff approves, rider accepts.
  const approveRequest = trpc.orders.approveRequest.useMutation({
    onSuccess: () => utils.orders.list.invalidate(),
  });
  const declineRequest = trpc.orders.declineRequest.useMutation({
    onSuccess: () => utils.orders.list.invalidate(),
  });
  const requestDelivery = trpc.orders.requestDelivery.useMutation({
    onSuccess: () => {
      utils.orders.availableDeliveries.invalidate();
      utils.orders.list.invalidate();
    },
  });
  const respondToOffer = trpc.orders.respondToOffer.useMutation({
    onSuccess: () => utils.orders.list.invalidate(),
  });
  const updateLocation = trpc.orders.updateLocation.useMutation();
  // Only managers dispatch riders — rider accounts never need this list.
  const ridersQuery = trpc.orders.riders.useQuery(undefined, {
    enabled: canManageOrders,
  });
  const riders = ridersQuery.data ?? [];
  // The rider's open pool — ready own-delivery orders nobody has taken yet.
  const availableQuery = trpc.orders.availableDeliveries.useQuery(undefined, {
    enabled: isRider,
    refetchInterval: 15_000,
  });

  const orders = useMemo(() => query.data ?? [], [query.data]);

  // ── Live location sharing (rider device) ──
  // While the signed-in rider has an ACCEPTED delivery on the road, their
  // device keeps posting its GPS position so the customer tracking map moves.
  const sharingIds = useMemo(
    () =>
      isRider && user
        ? orders
            .filter(
              (o) =>
                o.riderId === user.id &&
                o.riderOfferStatus === "accepted" &&
                (o.status === "ready" || o.status === "delivering"),
            )
            .map((o) => o.id)
        : [],
    [isRider, user, orders],
  );
  useEffect(() => {
    if (sharingIds.length === 0 || !navigator.geolocation) return;
    let lastPost = 0;
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        const nowMs = Date.now();
        if (nowMs - lastPost < 15_000) return; // throttle: one post per 15 s
        lastPost = nowMs;
        for (const orderId of sharingIds) {
          updateLocation.mutate({
            orderId,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            // Device ground speed (m/s) — powers the customer's live countdown.
            speed: pos.coords.speed ?? null,
          });
        }
      },
      () => {
        /* GPS denied — tracking map just stays put; no banner needed */
      },
      { enableHighAccuracy: true, maximumAge: 10_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharingIds.join(",")]);

  // Rider columns only appear while rider work is actually on the board.
  const boardColumns = useMemo<OrderStatus[]>(() => {
    const riderCols = BOARD_COLUMNS_RIDER.filter((c) =>
      orders.some((o) => o.status === c),
    );
    return [...BOARD_COLUMNS_BASE, ...riderCols, BOARD_COLUMNS_END];
  }, [orders]);

  // ── New delivery orders: beep + auto-print the kitchen ticket ──
  // The claim mutation makes exactly one board screen print each ticket, even
  // with the till and the kitchen display polling at the same time.
  const seenRef = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!query.data) return;
    const partnerActive = query.data.filter(
      (o) =>
        o.source !== "pos" &&
        (ACTIVE_ORDER_STATUSES as readonly string[]).includes(o.status),
    );
    if (seenRef.current === null) {
      // First load: everything already on the board is "seen" — no beep storm.
      seenRef.current = new Set(partnerActive.map((o) => o.id));
      return;
    }
    const seen = seenRef.current;
    const fresh = partnerActive.filter((o) => !seen.has(o.id));
    if (fresh.length === 0) return;
    for (const o of fresh) seen.add(o.id);
    beepNewOrder();
    const unprinted = fresh.filter((o) => o.kitchenPrintedAt === null);
    if (
      unprinted.length > 0 &&
      printerSettings.autoPrint &&
      direct !== null &&
      !claimPrinted.isPending
    ) {
      claimPrinted.mutate(
        { orderIds: unprinted.map((o) => o.id) },
        {
          onSuccess: (r) => {
            for (const id of r.claimed) {
              const order = unprinted.find((o) => o.id === id);
              if (order) void printTicket(order, true);
            }
            if (r.claimed.length > 0) utils.orders.list.invalidate();
          },
        },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data]);

  function payOrder(order: BoardOrder) {
    sessionStorage.setItem(
      "rbk.pos.payOrder",
      JSON.stringify({
        orderId: order.id,
        orderNo: order.orderNo,
        label: order.label,
        // Own-delivery fee — the POS adds it to the total so the cashier
        // collects exactly what the server charges.
        deliveryFeeKobo: order.deliveryFeeKobo ?? 0,
        lines: order.lines.map((l) => ({
          itemId: l.itemId,
          itemName: l.itemName,
          unitPriceKobo: l.unitPriceKobo,
          quantity: l.quantity,
          modifiers: l.modifiers.map((m) => ({
            group: m.group,
            option: m.option,
            optionId: m.optionId,
            priceDeltaKobo: m.priceDeltaKobo,
          })),
        })),
      }),
    );
    navigate("/pos");
  }

  async function printTicket(order: BoardOrder, silent = false) {
    try {
      const result = await printerManager.printKitchenTicket({
        orderNo: order.orderNo,
        label: order.label,
        notes: order.notes,
        staffName: order.staffName ?? ORDER_SOURCE_LABEL[order.source],
        placedAt: order.createdAt,
        delivery:
          order.source === "pos"
            ? null
            : {
                source: ORDER_SOURCE_LABEL[order.source],
                customerName: order.customerName,
                customerPhone: order.customerPhone,
                deliveryAddress: order.deliveryAddress,
              },
        lines: order.lines.map((l) => ({
          itemName: l.itemName,
          quantity: l.quantity,
          modifiers: l.modifiers.map((m) => ({ group: m.group, option: m.option })),
        })),
      });
      if (silent) return;
      if (result === "skipped") {
        setPrintHint("Connect a thermal printer (printer menu in the header) to print kitchen tickets.");
      } else {
        setPrintHint(null);
      }
    } catch {
      if (!silent) setPrintHint("Printing failed — check the printer and try again.");
    }
  }

  const boardMode = filter === "active";

  return (
    <div className="royal-scroll flex h-full min-h-0 flex-col overflow-y-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 border-b border-royal-line px-4 py-4 sm:px-6">
        <div>
          <h1 className="font-display text-2xl text-royal-cream">Orders</h1>
          <p className="mt-0.5 text-[10px] uppercase tracking-[0.25em] text-royal-dim">
            Kitchen tickets · refreshes automatically
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {canSeePartners && (
            <button
              type="button"
              onClick={() => setPartnersOpen(true)}
              title="Delivery partner connections (Glovo / Chowdeck)"
              className="flex items-center gap-2 rounded-full border border-royal-line px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-royal-dim transition-colors hover:border-royal-accent hover:text-royal-accent"
            >
              <Plug className="h-4 w-4" strokeWidth={1.75} />
              Partners
            </button>
          )}
          <button
            type="button"
            onClick={() => query.refetch()}
            title="Refresh now"
            className="flex h-10 w-10 items-center justify-center border border-royal-line text-royal-dim transition-colors hover:border-royal-accent hover:text-royal-accent"
          >
            <RefreshCw className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="flex items-center gap-2 rounded-full border border-royal-accent bg-royal-accent px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-royal-bg transition-colors hover:bg-royal-accent/85"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            New order
          </button>
        </div>
      </div>

      {/* Filter chips */}
      <div className="royal-scroll flex gap-2 overflow-x-auto border-b border-royal-line px-4 py-3 sm:px-6">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.15em] transition-colors ${
              filter === f.key
                ? "border-royal-accent bg-royal-accent text-royal-bg"
                : "border-royal-line text-royal-dim hover:border-royal-accent/60 hover:text-royal-cream"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {printHint && (
        <p className="mx-4 mt-3 flex items-start justify-between gap-3 border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-300 sm:mx-6">
          <span>{printHint}</span>
          <button type="button" onClick={() => setPrintHint(null)} aria-label="Dismiss">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </p>
      )}
      {(advance.error || cancel.error || riderAdvance.error || assignRider.error || approveRequest.error || declineRequest.error || requestDelivery.error || respondToOffer.error) && (
        <p className="mx-4 mt-3 border border-rose-400/40 bg-rose-400/10 px-3 py-2 text-xs text-rose-300 sm:mx-6">
          {advance.error?.message ??
            cancel.error?.message ??
            riderAdvance.error?.message ??
            assignRider.error?.message ??
            approveRequest.error?.message ??
            declineRequest.error?.message ??
            requestDelivery.error?.message ??
            respondToOffer.error?.message}
        </p>
      )}

      {/* Rider pool — ready deliveries waiting for a courier (rider logins) */}
      {isRider && (availableQuery.data?.length ?? 0) > 0 && (
        <div
          className="mx-4 mt-3 border border-royal-accent/50 bg-royal-accent/5 p-3 sm:mx-6"
          data-testid="rider-pool"
        >
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-accent">
            <Hand className="h-3.5 w-3.5" strokeWidth={1.75} />
            Ready for a rider — tap to ask dispatch
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {availableQuery.data!.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 border border-royal-line/60 bg-royal-surface/60 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-royal-cream">{a.orderNo}</p>
                  <p className="truncate text-xs text-royal-dim">
                    {a.deliveryZone ?? "Own rider"} · {formatNaira(a.deliveryFeeKobo)}
                    {a.etaMinutes ? ` · ~${formatEtaRange(a.etaMinutes)}` : ""}
                  </p>
                  <p className="truncate text-xs text-royal-dim/80">{a.deliveryAddress}</p>
                </div>
                <button
                  type="button"
                  data-testid={`pool-request-${a.id}`}
                  disabled={a.requested || requestDelivery.isPending}
                  onClick={() => requestDelivery.mutate({ orderId: a.id })}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                    a.requested
                      ? "border-royal-line text-royal-dim"
                      : "border-royal-accent bg-royal-accent text-royal-bg hover:bg-royal-accent/85"
                  } disabled:opacity-60`}
                >
                  {a.requested ? "Requested…" : "Take it"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live location notice (rider) */}
      {sharingIds.length > 0 && (
        <p className="mx-4 mt-3 flex items-center gap-2 border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-300 sm:mx-6">
          <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          Sharing your live location on {sharingIds.length} active{" "}
          {sharingIds.length === 1 ? "delivery" : "deliveries"} — customers can watch you on the tracking map.
        </p>
      )}

      {/* Body */}
      <div className="min-h-0 flex-1 px-4 py-4 sm:px-6">
        {query.isLoading && (
          <p className="py-16 text-center text-sm text-royal-dim">Loading orders…</p>
        )}
        {query.error && (
          <p className="py-16 text-center text-sm text-rose-400">{query.error.message}</p>
        )}
        {query.data && orders.length === 0 && (
          <div className="py-16 text-center">
            <ChefHat className="mx-auto h-10 w-10 text-royal-dim/40" strokeWidth={1.25} />
            <p className="mt-4 text-sm text-royal-dim">
              {boardMode
                ? "No active orders — the kitchen is clear."
                : "No orders match this filter."}
            </p>
          </div>
        )}

        {query.data && boardMode && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {boardColumns.map((col) => {
              const tickets = orders.filter((o) => o.status === col);
              return (
                <section key={col} className="flex min-h-0 flex-col">
                  <p className="mb-3 flex items-baseline justify-between border-b border-royal-line pb-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-royal-dim">
                      {ORDER_STATUS_LABEL[col]}
                    </span>
                    <span className="text-xs text-royal-dim/70">{tickets.length}</span>
                  </p>
                  <div className="space-y-3">
                    {tickets.map((o) => (
                      <TicketCard
                        key={o.id}
                        order={o}
                        now={now}
                        canManage={canManageOrders}
                        canPay={canPay}
                        isRider={isRider}
                        riderId={user?.id ?? null}
                        riders={riders}
                        printerReady={direct !== null}
                        pending={
                          advance.isPending ||
                          cancel.isPending ||
                          riderAdvance.isPending ||
                          assignRider.isPending
                        }
                        onAdvance={(to) => advance.mutate({ orderId: o.id, to })}
                        onRiderAdvance={(to) =>
                          riderAdvance.mutate({ orderId: o.id, to })
                        }
                        onAssignRider={(riderId) =>
                          assignRider.mutate({ orderId: o.id, riderId })
                        }
                        onApproveRequest={(requestId) =>
                          approveRequest.mutate({ requestId })
                        }
                        onDeclineRequest={(requestId) =>
                          declineRequest.mutate({ requestId })
                        }
                        onRespondToOffer={(accept) =>
                          respondToOffer.mutate({ orderId: o.id, accept })
                        }
                        onPay={() => payOrder(o)}
                        onPrint={() => printTicket(o)}
                        onCancel={() => setCancelling(o)}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {query.data && !boardMode && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {orders.map((o) => (
              <TicketCard
                key={o.id}
                order={o}
                now={now}
                canManage={canManageOrders}
                canPay={canPay}
                isRider={isRider}
                riderId={user?.id ?? null}
                riders={riders}
                printerReady={direct !== null}
                pending={
                  advance.isPending ||
                  cancel.isPending ||
                  riderAdvance.isPending ||
                  assignRider.isPending
                }
                onAdvance={(to) => advance.mutate({ orderId: o.id, to })}
                onRiderAdvance={(to) =>
                  riderAdvance.mutate({ orderId: o.id, to })
                }
                onAssignRider={(riderId) =>
                  assignRider.mutate({ orderId: o.id, riderId })
                }
                onApproveRequest={(requestId) =>
                  approveRequest.mutate({ requestId })
                }
                onDeclineRequest={(requestId) =>
                  declineRequest.mutate({ requestId })
                }
                onRespondToOffer={(accept) =>
                  respondToOffer.mutate({ orderId: o.id, accept })
                }
                onPay={() => payOrder(o)}
                onPrint={() => printTicket(o)}
                onCancel={() => setCancelling(o)}
              />
            ))}
          </div>
        )}
      </div>

      {newOpen && (
        <NewOrderModal
          autoPrintTicket={printerSettings.autoPrint && direct !== null}
          onClose={() => setNewOpen(false)}
          onCreated={() => {
            setNewOpen(false);
            utils.orders.list.invalidate();
            setFilter("active");
          }}
        />
      )}

      {partnersOpen && <PartnersModal onClose={() => setPartnersOpen(false)} />}

      {cancelling && (
        <CancelModal
          order={cancelling}
          pending={cancel.isPending}
          error={cancel.error?.message ?? null}
          onConfirm={(reason) =>
            cancel.mutate({ orderId: cancelling.id, reason })
          }
          onClose={() => {
            cancel.reset();
            setCancelling(null);
          }}
        />
      )}
    </div>
  );
}

function TicketCard({
  order,
  now,
  canManage,
  canPay,
  isRider,
  riderId,
  riders,
  printerReady,
  pending,
  onAdvance,
  onRiderAdvance,
  onAssignRider,
  onApproveRequest,
  onDeclineRequest,
  onRespondToOffer,
  onPay,
  onPrint,
  onCancel,
}: {
  order: BoardOrder;
  now: number;
  canManage: boolean;
  canPay: boolean;
  isRider: boolean;
  riderId: number | null;
  riders: Array<{ id: number; name: string }>;
  printerReady: boolean;
  pending: boolean;
  onAdvance: (to: OrderAdvanceStep) => void;
  onRiderAdvance: (to: "delivering" | "delivered") => void;
  onAssignRider: (riderId: number | null) => void;
  onApproveRequest: (requestId: number) => void;
  onDeclineRequest: (requestId: number) => void;
  onRespondToOffer: (accept: boolean) => void;
  onPay: () => void;
  onPrint: () => void;
  onCancel: () => void;
}) {
  const active = (ACTIVE_ORDER_STATUSES as readonly string[]).includes(order.status);
  /** Bill settled, kitchen possibly still working — no second charge. */
  const paid = order.saleId !== null;
  // ── Bank-transfer receipts (v58) ──
  // WhatsApp/Instagram customers paying by transfer send a photo of the
  // receipt; it lands on this card. Staff views it, then confirms the
  // payment (books the sale) or rejects a wrong/fake receipt.
  const utils = trpc.useUtils();
  const [viewingReceipt, setViewingReceipt] = useState<number | null>(null);
  const confirmTransfer = trpc.orders.confirmTransferPayment.useMutation({
    onSuccess: () => utils.orders.list.invalidate(),
  });
  const rejectReceipt = trpc.orders.rejectReceipt.useMutation({
    onSuccess: () => utils.orders.list.invalidate(),
  });
  const paymentError =
    confirmTransfer.error?.message ?? rejectReceipt.error?.message ?? null;
  /** Transfer order waiting for its receipt to be checked. */
  const awaitingTransfer =
    order.paymentMethod === "transfer" && !paid && order.status !== "cancelled";
  const pendingReceipts = order.pendingReceipts ?? [];
  const min = elapsedMinutes(order.createdAt, now);
  const elapsedTone =
    min >= ORDER_ELAPSED_LATE_MIN
      ? "border-rose-400/50 text-rose-300"
      : min >= ORDER_ELAPSED_WARN_MIN
        ? "border-amber-400/50 text-amber-300"
        : "border-royal-line text-royal-dim";
  const next = nextOrderStep(order.status, order.fulfillment);
  /** Own delivery = web/WhatsApp/Instagram orders our riders carry (never partner fleets). */
  const ownDelivery =
    order.fulfillment === "delivery" &&
    (order.source === "web" || order.source === "whatsapp" || order.source === "instagram");
  /** The signed-in rider is the courier on this ticket. */
  const mineAsRider = isRider && riderId !== null && order.riderId === riderId;
  /** Rider self-service step: ready → delivering → delivered. Unlocked ONLY
   *  after the rider Accepts the assignment (v57 handshake). */
  const riderStep: "delivering" | "delivered" | null =
    mineAsRider && order.riderOfferStatus === "accepted"
      ? order.status === "ready"
        ? "delivering"
        : order.status === "delivering"
          ? "delivered"
          : null
      : null;
  /** The rider still needs to answer this offer. */
  const offerPending = mineAsRider && order.riderOfferStatus === "offered";
  /** Staff-side dispatch state for the rider slot. */
  const offerTone =
    order.riderOfferStatus === "accepted"
      ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-300"
      : order.riderOfferStatus === "declined"
        ? "border-rose-400/50 text-rose-300"
        : "border-amber-400/50 bg-amber-400/10 text-amber-300";

  return (
    <article
      className={`min-w-0 border bg-royal-surface/60 p-3 sm:p-4 ${
        active && min >= ORDER_ELAPSED_LATE_MIN
          ? "border-rose-400/50"
          : "border-royal-line"
      }`}
    >
      {/* Top row: order no + source badge + elapsed / status — wraps on narrow cards */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm font-semibold text-royal-cream">
          <span className="whitespace-nowrap">{order.orderNo}</span>
          {order.source !== "pos" && (
            <span
              className={`border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${
                order.source === "glovo"
                  ? "border-amber-400/50 text-amber-300"
                  : order.source === "web"
                    ? "border-violet-400/50 text-violet-300"
                    : order.source === "whatsapp"
                      ? "border-green-400/50 text-green-300"
                      : order.source === "instagram"
                        ? "border-pink-400/50 text-pink-300"
                        : "border-teal-400/50 text-teal-300"
              }`}
            >
              {ORDER_SOURCE_LABEL[order.source]}
            </span>
          )}
          {paid && active && (
            <span
              data-testid="order-paid-badge"
              title={
                order.receiptNo
                  ? `Paid · receipt ${order.receiptNo} — stays here until served`
                  : "Paid — stays here until served"
              }
              className="border border-emerald-400/50 bg-emerald-400/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-emerald-300"
            >
              Paid
            </span>
          )}
          {!paid &&
            active &&
            (order.source === "web" ||
              order.source === "whatsapp" ||
              order.source === "instagram") &&
            order.paymentMethod !== "online" && (
              <span
                data-testid={`order-payment-${order.paymentMethod}`}
                className={`border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${
                  order.paymentMethod === "transfer"
                    ? "border-amber-400/50 bg-amber-400/10 text-amber-300"
                    : "border-royal-line text-royal-dim"
                }`}
              >
                {order.paymentMethod === "transfer"
                  ? "Transfer · awaiting receipt"
                  : "Pay on handover"}
              </span>
            )}
          {!paid && order.paymentMethod === "transfer" && pendingReceipts.length > 0 && (
            <span className="border border-royal-accent/60 bg-royal-accent/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-royal-accent">
              {pendingReceipts.length} receipt{pendingReceipts.length === 1 ? "" : "s"}
            </span>
          )}
          {order.source !== "pos" && order.settlementState && (
            <span
              data-testid={`order-settlement-${order.settlementState}`}
              title={
                order.settlementState === "settled"
                  ? `Settled via ${order.settlementInvoiceNo ?? "invoice"}`
                  : order.settlementState === "invoiced"
                    ? `On ${order.settlementInvoiceNo ?? "an invoice"} — awaiting partner payment`
                    : "The partner pays for this in a batch settlement — see Settlements"
              }
              className={`border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${
                order.settlementState === "settled"
                  ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-300"
                  : order.settlementState === "invoiced"
                    ? "border-royal-accent/50 bg-royal-accent/10 text-royal-accent"
                    : "border-amber-400/50 bg-amber-400/10 text-amber-300"
              }`}
            >
              {ORDER_SETTLEMENT_LABEL[order.settlementState]}
              {order.settlementInvoiceNo && order.settlementState !== "unsettled"
                ? ` · ${order.settlementInvoiceNo}`
                : ""}
            </span>
          )}
        </p>
        {active ? (
          <span
            className={`flex shrink-0 items-center gap-1 border px-2 py-0.5 text-[10px] font-semibold ${elapsedTone}`}
          >
            <Clock3 className="h-3 w-3" strokeWidth={2} />
            {formatElapsed(min)}
          </span>
        ) : (
          <span
            className={`border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
              order.status === "completed"
                ? "border-emerald-400/50 text-emerald-300"
                : "border-rose-400/50 text-rose-300"
            }`}
          >
            {ORDER_STATUS_LABEL[order.status]}
            {order.status === "completed" && order.receiptNo
              ? ` · ${order.receiptNo}`
              : ""}
          </span>
        )}
      </div>

      {/* Table / customer */}
      <p className="mt-1 font-display text-xl leading-tight text-royal-cream break-words">
        {order.label}
      </p>

      {/* Delivery details — partner fleets and our own riders */}
      {order.source !== "pos" && (
        <div className="mt-2 space-y-0.5 border border-royal-line/70 bg-royal-surface/40 px-2 py-1.5 text-xs text-royal-dim">
          <p className="flex items-center gap-1.5">
            <Bike className="h-3 w-3 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0 break-all">
              {ownDelivery
                ? `Delivery · ${order.deliveryZone ?? "Own rider"}`
                : `${ORDER_SOURCE_LABEL[order.source]} delivery`}
              {!ownDelivery && order.externalId ? ` · ${order.externalId}` : ""}
              {ownDelivery && (order.deliveryFeeKobo ?? 0) > 0
                ? ` · fee ${formatNaira(order.deliveryFeeKobo ?? 0)}`
                : ""}
            </span>
          </p>
          {order.customerPhone && <p className="pl-[18px]">{order.customerPhone}</p>}
          {order.deliveryAddress && (
            <p className="pl-[18px]">{order.deliveryAddress}</p>
          )}
          {ownDelivery && (
            <p className="pl-[18px] flex flex-wrap items-center gap-1.5">
              Rider:{" "}
              <span className={order.riderName ? "text-royal-cream" : "text-amber-300"}>
                {order.riderName ?? "Unassigned"}
              </span>
              {order.riderId !== null && order.riderOfferStatus !== "none" && (
                <span
                  className={`border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] ${offerTone}`}
                >
                  {RIDER_OFFER_LABEL[order.riderOfferStatus]}
                </span>
              )}
            </p>
          )}
          {ownDelivery && order.etaMinutes !== null && (
            <p className="pl-[18px] text-royal-dim/80">
              ETA: ~{formatEtaRange(order.etaMinutes)} from order time
            </p>
          )}
        </div>
      )}

      {order.notes && (
        <p className="mt-2 border border-amber-400/40 bg-amber-400/10 px-2 py-1 text-xs text-amber-300">
          {order.notes}
        </p>
      )}
      {order.status === "cancelled" && order.cancelReason && (
        <p className="mt-2 border border-rose-400/30 bg-rose-400/10 px-2 py-1 text-xs text-rose-300">
          {order.cancelReason}
        </p>
      )}

      {/* Transfer receipts — customer sent proof, staff confirms the money */}
      {awaitingTransfer && (
        <div
          className="mt-2 space-y-2 border border-amber-400/40 bg-amber-400/5 px-2 py-2"
          data-testid={`transfer-panel-${order.id}`}
        >
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-amber-300">
            <Landmark className="h-3 w-3" strokeWidth={1.75} />
            Bank transfer — awaiting confirmation
          </p>
          {pendingReceipts.map((rc) => (
            <div key={rc.receiptId} className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid={`view-receipt-${rc.receiptId}`}
                onClick={() => setViewingReceipt(rc.receiptId)}
                className="flex min-w-0 flex-1 items-center gap-1.5 border border-royal-line px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-royal-cream transition-colors hover:border-royal-accent hover:text-royal-accent"
              >
                <ImageIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                View receipt
              </button>
              <button
                type="button"
                title="Reject this receipt (wrong or unreadable)"
                disabled={rejectReceipt.isPending || confirmTransfer.isPending}
                onClick={() => rejectReceipt.mutate({ receiptId: rc.receiptId })}
                className="flex h-7 w-7 shrink-0 items-center justify-center border border-royal-line text-royal-dim transition-colors hover:border-rose-400 hover:text-rose-400 disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          ))}
          {canManage && (
            <button
              type="button"
              data-testid={`confirm-transfer-${order.id}`}
              disabled={confirmTransfer.isPending || rejectReceipt.isPending}
              onClick={() => confirmTransfer.mutate({ orderId: order.id })}
              className="w-full rounded-full border border-emerald-400 bg-emerald-400 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-royal-bg transition-colors hover:bg-emerald-400/85 disabled:opacity-40"
            >
              {confirmTransfer.isPending ? "Confirming…" : "Confirm payment received"}
            </button>
          )}
          {paymentError && (
            <p className="text-xs text-rose-400">{paymentError}</p>
          )}
        </div>
      )}

      {/* Lines */}
      <ul className="mt-3 space-y-1.5 border-t border-royal-line/60 pt-3">
        {order.lines.map((l, i) => (
          <li key={i}>
            <p className="flex items-baseline justify-between gap-2 text-sm text-royal-cream">
              <span>
                <span className="font-semibold">{l.quantity}×</span> {l.itemName}
              </span>
              <span className="shrink-0 text-xs text-royal-dim">
                {formatNaira(l.lineTotalKobo)}
              </span>
            </p>
            {l.modifiers.map((m, j) => (
              <p key={j} className="pl-5 text-xs text-royal-dim">
                · {m.option}
              </p>
            ))}
          </li>
        ))}
      </ul>

      <p className="mt-3 flex items-baseline justify-between border-t border-royal-line/60 pt-2 text-xs text-royal-dim">
        <span>
          {order.staffName ?? ORDER_SOURCE_LABEL[order.source]} ·{" "}
          {new Date(order.createdAt).toLocaleTimeString("en-NG", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
        <span className="text-sm font-semibold text-royal-cream">
          {formatNaira(order.totalKobo)}
        </span>
      </p>

      {/* Dispatch — managers hand own-delivery tickets to a rider */}
      {ownDelivery && canManage && active && order.status !== "delivered" && (
        <div className="mt-3 space-y-2">
          {/* Riders asking to take this order — approve one or assign directly */}
          {order.riderId === null && order.pendingRequests.length > 0 && (
            <div data-testid={`requests-${order.id}`}>
              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-royal-accent">
                Riders asking for this order
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {order.pendingRequests.map((q) => (
                  <span
                    key={q.requestId}
                    className="flex items-center gap-1 border border-royal-accent/50 bg-royal-accent/10 py-0.5 pl-2 pr-1 text-[10px] font-semibold text-royal-accent"
                  >
                    {q.riderName}
                    <button
                      type="button"
                      data-testid={`approve-${q.requestId}`}
                      title={`Approve ${q.riderName}`}
                      disabled={pending}
                      onClick={() => onApproveRequest(q.requestId)}
                      className="flex h-5 w-5 items-center justify-center border border-emerald-400/60 text-emerald-300 transition-colors hover:bg-emerald-400/20 disabled:opacity-40"
                    >
                      <Check className="h-3 w-3" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      data-testid={`decline-${q.requestId}`}
                      title={`Decline ${q.riderName}`}
                      disabled={pending}
                      onClick={() => onDeclineRequest(q.requestId)}
                      className="flex h-5 w-5 items-center justify-center border border-rose-400/60 text-rose-300 transition-colors hover:bg-rose-400/20 disabled:opacity-40"
                    >
                      <X className="h-3 w-3" strokeWidth={2} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center gap-2">
            <label
              htmlFor={`rider-${order.id}`}
              className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.15em] text-royal-dim"
            >
              Rider
            </label>
            <select
              id={`rider-${order.id}`}
              value={order.riderId ?? ""}
              disabled={pending}
              onChange={(e) =>
                onAssignRider(e.target.value === "" ? null : Number(e.target.value))
              }
              className="min-w-0 flex-1 border border-royal-line bg-royal-surface px-2 py-1.5 text-xs text-royal-cream focus:border-royal-accent focus:outline-none disabled:opacity-40"
            >
              <option value="">Unassigned</option>
              {riders.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Rider answers their assignment offer (v57) */}
      {offerPending && (
        <div className="mt-3 flex items-center gap-2" data-testid={`offer-${order.id}`}>
          <button
            type="button"
            disabled={pending}
            onClick={() => onRespondToOffer(true)}
            className="flex-1 rounded-full border border-emerald-400 bg-emerald-400 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-royal-bg transition-colors hover:bg-emerald-400/85 disabled:opacity-40"
          >
            Accept delivery
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => onRespondToOffer(false)}
            className="flex-1 rounded-full border border-rose-400 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-rose-300 transition-colors hover:bg-rose-400/10 disabled:opacity-40"
          >
            Decline
          </button>
        </div>
      )}


      {/* Actions */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {next && canManage && (
          next.to === "delivering" && ownDelivery &&
          (order.riderId === null || order.riderOfferStatus !== "accepted") ? (
            <p
              className="flex-1 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-300"
              title="The rider must accept the assignment before the food goes out"
            >
              {order.riderId === null ? "Assign a rider first" : "Waiting for rider to accept"}
            </p>
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={() => onAdvance(next.to)}
              className="flex-1 rounded-full border border-royal-accent bg-royal-accent px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-royal-bg transition-colors hover:bg-royal-accent/85 disabled:opacity-40"
            >
              {next.action}
            </button>
          )
        )}
        {riderStep && (
          <button
            type="button"
            disabled={pending}
            onClick={() => onRiderAdvance(riderStep)}
            className="flex-1 rounded-full border border-royal-accent bg-royal-accent px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-royal-bg transition-colors hover:bg-royal-accent/85 disabled:opacity-40"
          >
            {riderStep === "delivering" ? "Hand to rider" : "Mark delivered"}
          </button>
        )}
        {active && !paid && order.source !== "glovo" && order.source !== "chowdeck" && canPay && (
          <button
            type="button"
            onClick={onPay}
            title="Take payment in the POS"
            className="flex items-center gap-1.5 rounded-full border border-emerald-400/60 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-300 transition-colors hover:bg-emerald-400/10"
          >
            <CircleDollarSign className="h-3.5 w-3.5" strokeWidth={1.75} />
            Pay
          </button>
        )}
        <button
          type="button"
          onClick={onPrint}
          title={printerReady ? "Print kitchen ticket" : "Connect a printer to print tickets"}
          className="flex h-8 w-8 items-center justify-center border border-royal-line text-royal-dim transition-colors hover:border-royal-accent hover:text-royal-accent"
        >
          <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
        {canManage && !paid && order.status !== "completed" && order.status !== "cancelled" && (
          <button
            type="button"
            onClick={onCancel}
            title="Cancel order"
            className="flex h-8 w-8 items-center justify-center border border-royal-line text-royal-dim transition-colors hover:border-rose-400 hover:text-rose-400"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
        {paid && order.paymentMethod === "transfer" && order.source !== "pos" && (
          <button
            type="button"
            onClick={() => setViewingReceipt(-1)}
            title="View the customer's transfer receipt"
            className="flex h-8 w-8 items-center justify-center border border-royal-line text-royal-dim transition-colors hover:border-royal-accent hover:text-royal-accent"
          >
            <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {viewingReceipt === -1 && (
        <TransferReceiptsModal
          orderId={order.id}
          orderNo={order.orderNo}
          onClose={() => setViewingReceipt(null)}
        />
      )}
      {viewingReceipt !== null && viewingReceipt > 0 && (
        <ReceiptImageModal
          receiptId={viewingReceipt}
          onClose={() => setViewingReceipt(null)}
        />
      )}
    </article>
  );
}

function ReceiptImageModal({
  receiptId,
  onClose,
}: {
  receiptId: number;
  onClose: () => void;
}) {
  const image = trpc.orders.receiptImage.useQuery({ receiptId });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/80" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-lg flex-col border border-royal-line bg-royal-bg">
        <div className="flex items-center justify-between border-b border-royal-line px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-royal-accent">
            Transfer receipt #{receiptId}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 text-royal-dim transition-colors hover:text-royal-cream"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
        <div className="royal-scroll min-h-40 flex-1 overflow-y-auto p-4">
          {image.isLoading && (
            <p className="py-10 text-center text-sm text-royal-dim">Loading receipt…</p>
          )}
          {image.isError && (
            <p className="py-10 text-center text-sm text-rose-400">{image.error.message}</p>
          )}
          {image.data && (
            <img
              src={image.data.dataUrl}
              alt={`Transfer receipt ${receiptId}`}
              className="mx-auto max-h-[70vh] w-auto max-w-full border border-royal-line/50"
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** All receipts tied to a paid transfer order — audit trail after confirm. */
function TransferReceiptsModal({
  orderId,
  orderNo,
  onClose,
}: {
  orderId: number;
  orderNo: string;
  onClose: () => void;
}) {
  const receipts = trpc.orders.orderReceipts.useQuery({ orderId });
  const [viewing, setViewing] = useState<number | null>(null);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/80" onClick={onClose} />
      <div className="relative w-full max-w-md border border-royal-line bg-royal-bg p-5">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-royal-accent">
            Transfer receipts · {orderNo}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 text-royal-dim transition-colors hover:text-royal-cream"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
        {receipts.isLoading && (
          <p className="py-8 text-center text-sm text-royal-dim">Loading…</p>
        )}
        {receipts.isError && (
          <p className="py-8 text-center text-sm text-rose-400">{receipts.error.message}</p>
        )}
        {receipts.data && receipts.data.length === 0 && (
          <p className="py-8 text-center text-sm text-royal-dim">No receipts on this order.</p>
        )}
        <ul className="mt-3 space-y-2">
          {(receipts.data ?? []).map((rc) => (
            <li
              key={rc.id}
              className="flex items-center gap-2 border border-royal-line/60 px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs text-royal-cream">
                  Receipt #{rc.id} ·{" "}
                  <span
                    className={
                      rc.status === "confirmed"
                        ? "text-emerald-300"
                        : rc.status === "rejected"
                          ? "text-rose-300"
                          : "text-amber-300"
                    }
                  >
                    {rc.status}
                  </span>
                </p>
                <p className="text-[10px] text-royal-dim">
                  {new Date(rc.createdAt).toLocaleString("en-NG")}
                  {rc.reviewerName ? ` · by ${rc.reviewerName}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewing(rc.id)}
                className="flex h-7 w-7 shrink-0 items-center justify-center border border-royal-line text-royal-dim transition-colors hover:border-royal-accent hover:text-royal-accent"
              >
                <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      {viewing !== null && (
        <ReceiptImageModal receiptId={viewing} onClose={() => setViewing(null)} />
      )}
    </div>
  );
}

function CancelModal({
  order,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  order: BoardOrder;
  pending: boolean;
  error: string | null;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative w-full max-w-md border border-royal-line bg-royal-bg p-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-rose-400">
          Cancel order
        </p>
        <p className="mt-2 font-display text-xl text-royal-cream">
          {order.orderNo} — {order.label}
        </p>
        <p className="mt-1 text-xs text-royal-dim">
          The kitchen stops working on this ticket. This can't be undone.
        </p>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          placeholder="Reason (e.g. customer left, entered by mistake)"
          className="mt-4 w-full border border-royal-line bg-transparent px-3 py-2 text-sm text-royal-cream placeholder:text-royal-dim/50 focus:border-royal-accent focus:outline-none"
        />
        {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-royal-line py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-royal-dim transition-colors hover:text-royal-cream"
          >
            Keep order
          </button>
          <button
            type="button"
            disabled={pending || reason.trim().length < 3}
            onClick={() => onConfirm(reason.trim())}
            className="flex-1 rounded-full border border-rose-400 bg-rose-400 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-royal-bg transition-colors hover:bg-rose-400/85 disabled:opacity-40"
          >
            {pending ? "Cancelling…" : "Cancel order"}
          </button>
        </div>
      </div>
    </div>
  );
}
