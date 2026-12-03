import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { Bell, ChefHat, CheckCheck, Loader2, Package, XCircle } from "lucide-react";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { useCustomer } from "./customer";
import { APP } from "./shopTheme";

function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}

/** Friendly copy per order status — shown as a notification line. */
function noticeFor(status: string): { icon: "cook" | "pack" | "done" | "cancel"; title: string; body: string } {
  switch (status) {
    case "preparing":
      return { icon: "cook", title: "The kitchen is on it", body: "Your order is being prepared." };
    case "ready":
      return { icon: "pack", title: "Your order is ready", body: "Come and pick it up — it's hot and waiting." };
    case "delivering":
      return { icon: "pack", title: "Rider on the way", body: "Your order is out for delivery." };
    case "delivered":
    case "served":
    case "completed":
      return { icon: "done", title: "Order completed", body: "Enjoy your meal — see you again soon." };
    case "cancelled":
      return { icon: "cancel", title: "Order cancelled", body: "This order was cancelled. Any online payment is refunded." };
    default:
      return { icon: "pack", title: "Order received", body: "We have your order — the kitchen will confirm shortly." };
  }
}

const ICONS = {
  cook: ChefHat,
  pack: Package,
  done: CheckCheck,
  cancel: XCircle,
};

/**
 * Notifications (v49) — derived from the customer's real orders: every
 * status change becomes a notification line, newest first.
 */
export default function NotificationsPage() {
  const [customer] = useCustomer();
  const navigate = useNavigate();
  const ordersQ = trpc.webshop.myOrders.useQuery(
    { limit: 30 },
    { enabled: Boolean(customer), retry: false },
  );

  useEffect(() => {
    if (!customer) navigate("/order/account", { replace: true });
  }, [customer, navigate]);
  if (!customer) return null;

  const rows = ordersQ.data ?? [];

  return (
    <AppShell title="Notifications">
      <div className="mx-auto max-w-3xl px-5 pt-6 md:px-8" data-testid="notifications-page">
        <div
          className="flex items-center gap-3 rounded-2xl px-5 py-4"
          style={{ background: APP.night, color: APP.cream }}
        >
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ background: APP.nightSoft, border: `1px solid ${APP.nightLine}` }}
          >
            <Bell className="h-5 w-5" style={{ color: APP.gold }} />
          </span>
          <div>
            <h1 className="font-display text-2xl">Notifications</h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-70">
              Order updates
            </p>
          </div>
        </div>

        {ordersQ.isLoading ? (
          <div className="mt-10 flex items-center justify-center gap-2 text-sm" style={{ color: APP.inkSoft }}>
            <Loader2 className="h-4 w-4 animate-spin" /> Loading updates…
          </div>
        ) : rows.length === 0 ? (
          <div
            className="mt-6 rounded-2xl border-2 border-dashed px-6 py-14 text-center"
            style={{ borderColor: APP.nightLine, background: "#fff" }}
            data-testid="notifications-empty"
          >
            <Bell className="mx-auto h-8 w-8" style={{ color: APP.inkSoft }} />
            <p className="mt-3 text-sm font-bold" style={{ color: APP.night }}>
              Nothing yet
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed" style={{ color: APP.inkSoft }}>
              When you order, every kitchen update lands here.
            </p>
            <Link
              to="/order"
              className="mt-5 inline-block rounded-full px-6 py-3 text-sm font-bold text-white"
              style={{ background: APP.purple }}
            >
              Order something
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-2.5">
            {rows.map((o) => {
              const n = noticeFor(o.status);
              const Icon = ICONS[n.icon];
              return (
                <Link
                  key={o.orderId}
                  to={`/order/track?no=${o.orderNo}`}
                  className="flex items-start gap-3 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
                  data-testid={`notification-${o.orderNo}`}
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                    style={{
                      background: n.icon === "cancel" ? "#FDE8E0" : APP.cream,
                      color: n.icon === "cancel" ? APP.orange : APP.purple,
                    }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-bold" style={{ color: APP.night }}>
                        {n.title}
                      </span>
                      <span className="shrink-0 text-[10px] font-semibold" style={{ color: APP.inkSoft }}>
                        {timeAgo(o.updatedAt)}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs leading-5" style={{ color: APP.inkSoft }}>
                      Order {o.orderNo} · {n.body}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
