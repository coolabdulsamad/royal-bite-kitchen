import { useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowRight,
  Bike,
  ClipboardList,
  LogIn,
  PackageOpen,
  RefreshCcw,
  Search,
} from "lucide-react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../api/router";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { addToCart, saveCart, type CartLine } from "./cart";
import { useCustomer } from "./customer";
import { REORDER_NOTE_KEY } from "./AccountPage";
import { APP, formatShopNaira } from "./shopTheme";

type RouterOutputs = inferRouterOutputs<AppRouter>;
type MyOrder = RouterOutputs["webshop"]["myOrders"][number];

const STATUS_LABEL: Record<string, string> = {
  placed: "Order received",
  preparing: "In the kitchen",
  ready: "Ready",
  delivering: "Rider on the way",
  delivered: "Delivered",
  served: "Served",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** "Ready" means different things on pickup vs own-delivery tickets. */
function orderStatusLabel(order: MyOrder): string {
  if (order.status === "ready") {
    return order.fulfillment === "delivery" ? "Ready — rider pickup" : "Ready for pickup";
  }
  return STATUS_LABEL[order.status] ?? order.status;
}

/** Live statuses get the purple chip; everything else is quiet ink. */
function isLiveStatus(status: string): boolean {
  return (
    status === "placed" ||
    status === "preparing" ||
    status === "ready" ||
    status === "delivering" ||
    status === "delivered"
  );
}

function formatPlaced(iso: string): string {
  return new Date(iso).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** One-tap reorder: rebuilds the cart from live prices, notes dropped items. */
export function useReorder() {
  const navigate = useNavigate();
  const reorder = trpc.webshop.reorder.useMutation({
    onSuccess: (res) => {
      let lines: CartLine[] = [];
      for (const l of res.available) {
        lines = addToCart(
          lines,
          { id: l.itemId, name: l.name, priceKobo: l.unitPriceKobo, imageUrl: l.imageUrl ?? "" },
          l.modifiers,
          l.quantity,
        );
      }
      saveCart(lines);
      if (res.unavailable.length > 0) {
        sessionStorage.setItem(
          REORDER_NOTE_KEY,
          `Some items from ${res.orderNo} are no longer available: ${res.unavailable
            .map((u) => u.name)
            .join(", ")}.`,
        );
      }
      navigate("/order/checkout");
    },
  });
  return reorder;
}

/** Order card shared by the Orders tab and the account dashboard. */
export function OrderCard({
  order,
  onReorder,
  reordering,
}: {
  order: MyOrder;
  onReorder: () => void;
  reordering: boolean;
}) {
  const live = isLiveStatus(order.status);
  return (
    <div
      className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
      data-testid={`order-row-${order.orderNo}`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold" style={{ color: APP.night }}>{order.orderNo}</p>
        <span
          className="rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em]"
          style={
            order.status === "cancelled"
              ? { background: APP.orange, color: "#fff" }
              : live
                ? { background: APP.purple, color: "#fff" }
                : { background: APP.cream, color: APP.inkSoft }
          }
          data-testid={`order-status-${order.orderNo}`}
        >
          {orderStatusLabel(order)}
        </span>
      </div>
      <p className="mt-1.5 text-xs" style={{ color: APP.inkSoft }}>
        {formatPlaced(order.placedAt)} ·{" "}
        {order.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
      </p>
      {order.fulfillment === "delivery" && (
        <p
          className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold"
          style={{ color: APP.purple }}
          data-testid={`order-delivery-${order.orderNo}`}
        >
          <Bike className="h-3.5 w-3.5" />
          Own-rider delivery
          {(order.deliveryFeeKobo ?? 0) > 0
            ? ` · fee ${formatShopNaira(order.deliveryFeeKobo ?? 0)}`
            : ""}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between border-t pt-3" style={{ borderColor: APP.cream }}>
        <p className="text-sm font-bold" style={{ color: APP.night }}>
          {formatShopNaira(order.totalKobo)}
        </p>
        <div className="flex gap-3">
          {live && (
            <Link
              to={`/order/track?no=${encodeURIComponent(order.orderNo)}`}
              className="rounded-full px-3.5 py-1.5 text-xs font-bold text-white"
              style={{ background: APP.purple }}
              data-testid={`track-${order.orderNo}`}
            >
              Track
            </Link>
          )}
          <button
            type="button"
            onClick={onReorder}
            disabled={reordering}
            className="flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold disabled:opacity-40"
            style={{ background: APP.cream, color: APP.night }}
            data-testid={`reorder-${order.orderNo}`}
          >
            <RefreshCcw className="h-3 w-3" />
            Order again
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Orders tab — signed-in customers see their history with tracking and
 * one-tap reorder; guests get a track-by-number form instead.
 */
export default function OrdersPage() {
  const [customer] = useCustomer();
  const reorder = useReorder();
  const ordersQuery = trpc.webshop.myOrders.useQuery(
    { limit: 20 },
    { enabled: Boolean(customer), retry: false },
  );
  const orders = ordersQuery.data ?? [];

  return (
    <AppShell title="Orders">
      <div className="mx-auto max-w-[1440px] px-5 pt-6 md:px-8" data-testid="orders-page">
        <h1 className="font-display text-3xl md:text-4xl" style={{ color: APP.night }}>
          Your orders
        </h1>

        {customer ? (
          <>
            {ordersQuery.isLoading && (
              <p className="py-10 text-center text-sm" style={{ color: APP.inkSoft }}>
                Loading…
              </p>
            )}
            {ordersQuery.data && orders.length === 0 && (
              <div className="py-12 text-center" data-testid="orders-empty">
                <PackageOpen className="mx-auto h-10 w-10" style={{ color: APP.inkSoft }} />
                <p className="mt-3 font-display text-2xl" style={{ color: APP.night }}>
                  No orders yet
                </p>
                <Link
                  to="/order"
                  className="mt-4 inline-block rounded-full px-6 py-3 text-sm font-bold text-white"
                  style={{ background: APP.purple }}
                >
                  Order something nice
                </Link>
              </div>
            )}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {orders.map((o) => (
                <OrderCard
                  key={o.orderId}
                  order={o}
                  onReorder={() => reorder.mutate({ orderId: o.orderId })}
                  reordering={reorder.isPending}
                />
              ))}
            </div>
          </>
        ) : (
          <GuestTrack />
        )}
      </div>
    </AppShell>
  );
}

/** Guest view — sign-in prompt + track-by-order-number form. */
function GuestTrack() {
  const navigate = useNavigate();
  const [orderNo, setOrderNo] = useState("");
  const canTrack = orderNo.trim().length >= 4;

  return (
    <div className="mt-4 lg:grid lg:grid-cols-2 lg:gap-6" data-testid="orders-guest">
      <div
        className="rounded-2xl p-4 md:p-6"
        style={{ background: APP.nightSoft, color: APP.cream }}
      >
        <div className="flex items-center gap-3">
          <LogIn className="h-5 w-5" style={{ color: APP.gold }} />
          <p className="text-sm font-semibold md:text-base">Sign in for your full order history</p>
        </div>
        <p className="mt-2 text-xs opacity-80 md:text-sm">
          With a quick phone sign-in you get one-tap reorder, saved addresses and
          every order in one place.
        </p>
        <Link
          to="/order/account"
          className="mt-3 inline-block rounded-full px-5 py-2.5 text-xs font-bold"
          style={{ background: APP.orange, color: "#fff" }}
          data-testid="orders-signin"
        >
          Sign in with my phone
        </Link>
      </div>

      <div
        className="mt-4 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)] md:p-6 lg:mt-0"
        data-testid="orders-track-form"
      >
        <p className="flex items-center gap-2 text-sm font-bold" style={{ color: APP.night }}>
          <ClipboardList className="h-4 w-4" style={{ color: APP.purple }} />
          Track an order
        </p>
        <p className="mt-1 text-xs" style={{ color: APP.inkSoft }}>
          Ordered as a guest? Enter the order number from your confirmation.
        </p>
        <div className="mt-3 flex gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-xl px-3 py-2.5" style={{ background: APP.cream }}>
            <Search className="h-4 w-4 shrink-0" style={{ color: APP.inkSoft }} />
            <input
              value={orderNo}
              onChange={(e) => setOrderNo(e.target.value)}
              placeholder="ORD-1029384"
              className="w-full bg-transparent text-sm outline-none placeholder:opacity-40"
              data-testid="guest-track-input"
            />
          </div>
          <button
            type="button"
            disabled={!canTrack}
            onClick={() => navigate(`/order/track?no=${encodeURIComponent(orderNo.trim())}`)}
            className="flex items-center gap-1 rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-40"
            style={{ background: APP.purple }}
            data-testid="guest-track-submit"
          >
            Track
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
