import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { ArrowLeft, ClipboardList, Home, ShoppingBag, User } from "lucide-react";
import { APP } from "./shopTheme";
import { useCart, cartCount } from "./cart";
import { useCustomer } from "./customer";
import NotificationBell from "./NotificationBell";
import PageGuide from "@/components/PageGuide";

/**
 * Customer app shell — responsive frame shared by every shop page.
 * Phones get the deep-purple brand bar + fixed bottom tab bar;
 * tablets and desktops get a full-width brand bar with the same
 * navigation inline and no bottom bar.
 */
export default function AppShell({
  children,
  title,
  backTo,
  backLabel = "Back",
}: {
  children: ReactNode;
  title?: string;
  /** When set, renders a back pill above the page content (sub-pages). */
  backTo?: string;
  backLabel?: string;
}) {
  const { pathname } = useLocation();
  const [cart] = useCart();
  const [customer] = useCustomer();
  const count = cartCount(cart);

  const tabs = [
    { to: "/order", label: "Home", icon: Home, testid: "tab-home" },
    { to: "/order/orders", label: "Orders", icon: ClipboardList, testid: "tab-orders" },
    { to: "/order/cart", label: "Cart", icon: ShoppingBag, badge: count, testid: "tab-cart" },
    { to: "/order/account", label: "Account", icon: User, testid: "tab-account" },
  ] as const;

  function isActive(to: string) {
    return to === "/order"
      ? pathname === "/order" || pathname === "/order/menu"
      : pathname.startsWith(to);
  }

  return (
    <div className="min-h-screen" style={{ background: APP.cream, color: APP.ink }}>
      {/* Brand bar — full width on every device */}
      <header
        className="sticky top-0 z-30"
        style={{ background: APP.night, color: APP.cream }}
        data-testid="shop-brandbar"
      >
        <div className="flex w-full items-center justify-between px-5 py-3.5 md:px-8">
          <Link to="/order" className="flex items-center gap-2.5">
            <img
              src="/logo.jpeg"
              alt="Royal Bite Kitchen"
              className="h-10 w-10 rounded-full object-cover ring-2 ring-white/25"
              data-testid="brandbar-logo"
            />
            <span className="leading-tight">
              <span className="block font-display text-lg tracking-wide">ROYAL BITE</span>
              <span className="block text-[10px] uppercase tracking-[0.28em] opacity-70">
                Kitchen · Abuja
              </span>
            </span>
          </Link>

          {/* Desktop / tablet nav — inline in the brand bar */}
          <nav className="hidden items-center gap-1 md:flex" data-testid="shop-topnav">
            {tabs.map((t) => {
              const active = isActive(t.to);
              const Icon = t.icon;
              return (
                <Link
                  key={t.to}
                  to={t.to}
                  className="relative flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold"
                  style={{
                    background: active ? "rgba(255,255,255,0.14)" : "transparent",
                    color: APP.cream,
                    opacity: active ? 1 : 0.75,
                  }}
                  data-testid={`topnav-${t.testid}`}
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                  {"badge" in t && t.badge! > 0 ? (
                    <span
                      className="ml-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
                      style={{ background: APP.orange }}
                      data-testid="cart-badge-top"
                    >
                      {t.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <NotificationBell />
            <Link
              to="/order/account"
              className="flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold"
              style={{ background: "rgba(255,255,255,0.10)", color: APP.cream }}
              data-testid="brandbar-account"
            >
              <User className="h-3.5 w-3.5" />
              {customer ? customer.name.split(" ")[0] : "Sign in"}
            </Link>
          </div>
        </div>
        {title ? (
          <div className="w-full px-5 pb-2 text-xs uppercase tracking-[0.2em] opacity-70 md:px-8">
            {title}
          </div>
        ) : null}
      </header>

      {/* Page content — full width; pages constrain their own reading width */}
      <main className="w-full pb-28 md:pb-12">
        {backTo ? (
          <div className="px-5 pt-4 md:px-8" data-testid="back-row">
            <Link
              to={backTo}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white"
              style={{ background: APP.night }}
              data-testid="back-button"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </Link>
          </div>
        ) : null}
        {children}
      </main>

      {/* Bottom tab bar — phones only; md+ uses the inline nav above */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 md:hidden"
        style={{ background: "#fff", borderTop: `1px solid ${APP.cream}` }}
        data-testid="shop-tabbar"
      >
        <div className="mx-auto grid max-w-md grid-cols-4">
          {tabs.map((t) => {
            const active = isActive(t.to);
            const Icon = t.icon;
            return (
              <Link
                key={t.to}
                to={t.to}
                className="relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold"
                style={{ color: active ? APP.purple : APP.inkSoft }}
                data-testid={t.testid}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {"badge" in t && t.badge! > 0 ? (
                    <span
                      className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
                      style={{ background: APP.orange }}
                      data-testid="cart-badge"
                    >
                      {t.badge}
                    </span>
                  ) : null}
                </span>
                {t.label}
                {active ? (
                  <span
                    className="absolute bottom-0 h-0.5 w-8 rounded-full"
                    style={{ background: APP.purple }}
                  />
                ) : null}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Floating "explain this page" button */}
      <PageGuide variant="shop" />
    </div>
  );
}
