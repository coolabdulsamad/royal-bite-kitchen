import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Bell, ChefHat, CheckCheck, Loader2, Package, XCircle } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { useCustomer } from "./customer";
import { APP } from "./shopTheme";
import {
  markNotifSeen,
  noticeFor,
  timeAgo,
  useNotifSeen,
  type NoticeIcon,
} from "./notifications";

const ICONS: Record<NoticeIcon, typeof ChefHat> = {
  cook: ChefHat,
  pack: Package,
  done: CheckCheck,
  cancel: XCircle,
};

/**
 * Notification bell — lives in the brand bar on every screen size.
 * Unread badge = order updates newer than the last time the customer
 * opened the panel or the Notifications page. Polls every 30s so
 * tracking updates ("rider on the way", "order ready") arrive live.
 * Signed-out visitors are routed to sign in first.
 */
export default function NotificationBell() {
  const [customer] = useCustomer();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const seen = useNotifSeen();

  const ordersQ = trpc.webshop.myOrders.useQuery(
    { limit: 10 },
    {
      enabled: Boolean(customer),
      retry: false,
      refetchInterval: 30_000,
      refetchIntervalInBackground: false,
    },
  );

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const rows = ordersQ.data ?? [];
  const unread = customer
    ? rows.filter((o) => new Date(o.updatedAt).getTime() > seen).length
    : 0;

  function toggle() {
    if (!customer) {
      navigate("/order/account");
      return;
    }
    if (open) {
      setOpen(false);
      return;
    }
    setOpenedAt(seen);
    setOpen(true);
    // Opening the panel marks everything seen — the badge clears,
    // while rows still show a gold dot if they were unread on open.
    markNotifSeen();
  }

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={toggle}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-full"
        style={{ background: "rgba(255,255,255,0.10)", color: APP.cream }}
        data-testid="notif-bell"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span
            className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
            style={{ background: APP.orange }}
            data-testid="notif-badge"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && customer && (
        <div
          className="fixed inset-x-3 top-[4.25rem] z-50 overflow-hidden rounded-2xl bg-white shadow-[0_16px_50px_rgba(36,16,51,0.28)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[21rem] sm:max-w-[calc(100vw-2rem)]"
          style={{ border: `1px solid ${APP.cream}` }}
          data-testid="notif-panel"
        >
          <div
            className="flex items-center justify-between px-4 py-3"
            style={{ background: APP.night, color: APP.cream }}
          >
            <p className="text-sm font-bold">Notifications</p>
            <p className="text-[9px] font-bold uppercase tracking-[0.22em] opacity-70">
              Order updates
            </p>
          </div>

          {ordersQ.isLoading ? (
            <div
              className="flex items-center justify-center gap-2 px-4 py-8 text-xs"
              style={{ color: APP.inkSoft }}
            >
              <Loader2 className="h-4 w-4 animate-spin" /> Checking for updates…
            </div>
          ) : rows.length === 0 ? (
            <div className="px-4 py-8 text-center" data-testid="notif-empty">
              <Bell className="mx-auto h-6 w-6" style={{ color: APP.inkSoft }} />
              <p className="mt-2 text-xs font-bold" style={{ color: APP.night }}>
                Nothing yet
              </p>
              <p className="mt-0.5 text-[11px] leading-4" style={{ color: APP.inkSoft }}>
                When you order, every kitchen update lands here.
              </p>
            </div>
          ) : (
            <div className="max-h-[22rem] overflow-y-auto">
              {rows.slice(0, 6).map((o) => {
                const n = noticeFor(o.status);
                const Icon = ICONS[n.icon];
                const isNew = new Date(o.updatedAt).getTime() > openedAt;
                return (
                  <Link
                    key={o.orderId}
                    to={`/order/track?no=${o.orderNo}`}
                    onClick={() => setOpen(false)}
                    className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-neutral-50"
                    style={{ borderTop: `1px solid ${APP.cream}` }}
                    data-testid={`notif-item-${o.orderNo}`}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{
                        background: n.icon === "cancel" ? "#FDE8E0" : APP.cream,
                        color: n.icon === "cancel" ? APP.orange : APP.purple,
                      }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span
                          className="truncate text-xs font-bold"
                          style={{ color: APP.night }}
                        >
                          {n.title}
                        </span>
                        <span
                          className="shrink-0 text-[9px] font-semibold"
                          style={{ color: APP.inkSoft }}
                        >
                          {timeAgo(o.updatedAt)}
                        </span>
                      </span>
                      <span
                        className="mt-0.5 block text-[11px] leading-4"
                        style={{ color: APP.inkSoft }}
                      >
                        Order {o.orderNo} · {n.body}
                      </span>
                    </span>
                    {isNew && (
                      <span
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                        style={{ background: APP.gold }}
                        data-testid={`notif-new-${o.orderNo}`}
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          )}

          <Link
            to="/order/notifications"
            onClick={() => setOpen(false)}
            className="block px-4 py-3 text-center text-xs font-bold"
            style={{
              color: APP.purple,
              borderTop: `1px solid ${APP.cream}`,
              background: "#fff",
            }}
            data-testid="notif-view-all"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
