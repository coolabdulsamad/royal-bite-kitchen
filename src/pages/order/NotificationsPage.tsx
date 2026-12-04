import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { Bell, ChefHat, CheckCheck, Loader2, Package, XCircle } from "lucide-react";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { useCustomer } from "./customer";
import { APP } from "./shopTheme";
import { markNotifSeen, noticeFor, timeAgo } from "./notifications";

const ICONS = {
  cook: ChefHat,
  pack: Package,
  done: CheckCheck,
  cancel: XCircle,
};

/**
 * Notifications — derived from the customer's real orders: every
 * status change becomes a notification line, newest first. Opening
 * this page marks everything seen (clears the brand-bar badge).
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

  // Visiting the page = everything read.
  useEffect(() => {
    if (customer) markNotifSeen();
  }, [customer]);

  if (!customer) return null;

  const rows = ordersQ.data ?? [];

  return (
    <AppShell title="Notifications" backTo="/order/account" backLabel="Account">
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
