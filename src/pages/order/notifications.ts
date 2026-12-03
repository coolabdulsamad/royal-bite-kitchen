import { useEffect, useState } from "react";

/**
 * Order-notification state shared by the bell (AppShell) and the
 * Notifications page. "Seen" is a timestamp in localStorage — any order
 * updated after it counts as unread. Updates cross components via a
 * window event (same pattern as useCustomer / useFavorites).
 */
const SEEN_KEY = "rbk.shop.notifSeen";
const SEEN_EVENT = "rbk-notif-seen";

export function getNotifSeen(): number {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function markNotifSeen(ts: number = Date.now()) {
  try {
    localStorage.setItem(SEEN_KEY, String(ts));
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
}

export function useNotifSeen(): number {
  const [seen, setSeen] = useState<number>(getNotifSeen);
  useEffect(() => {
    const refresh = () => setSeen(getNotifSeen());
    window.addEventListener(SEEN_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(SEEN_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return seen;
}

export function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}

export type NoticeIcon = "cook" | "pack" | "done" | "cancel";

/** Friendly copy per order status — shown as a notification line. */
export function noticeFor(status: string): { icon: NoticeIcon; title: string; body: string } {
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
