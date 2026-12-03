import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { ClipboardList, Home, ShoppingBag, User } from "lucide-react";
import { APP } from "./shopTheme";
import { useCart, cartCount } from "./cart";
import { useCustomer } from "./customer";

/**
 * Customer app shell — mobile-first frame shared by every shop page:
 * a deep-purple brand bar on top and the fixed bottom tab bar
 * (Home / Orders / Cart / Account). Content pages render inside the
 * cream content area; the shell owns no data of its own.
 */
export default function AppShell({
  children,
  title,
}: {
  children: ReactNode;
  title?: string;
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

  return (
    <div className="min-h-screen" style={{ background: APP.cream, color: APP.ink }}>
      {/* Brand bar */}
      <header
        className="sticky top-0 z-30"
        style={{ background: APP.night, color: APP.cream }}
        data-testid="shop-brandbar"
      >
        <div className="mx-auto flex max-w-md items-center justify-between px-5 py-3.5">
          <Link to="/order" className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-lg font-bold"
              style={{ background: APP.orange, color: "#fff" }}
            >
              R
            </span>
            <span className="leading-tight">
              <span className="block font-display text-lg tracking-wide">ROYAL BITE</span>
              <span className="block text-[10px] uppercase tracking-[0.28em] opacity-70">
                Kitchen · Abuja
              </span>
            </span>
          </Link>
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
        {title ? (
          <div className="mx-auto max-w-md px-5 pb-2 text-xs uppercase tracking-[0.2em] opacity-70">
            {title}
          </div>
        ) : null}
      </header>

      {/* Page content — padded for the fixed tab bar */}
      <main className="mx-auto max-w-md pb-28">{children}</main>

      {/* Bottom tab bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30"
        style={{ background: "#fff", borderTop: `1px solid ${APP.cream}` }}
        data-testid="shop-tabbar"
      >
        <div className="mx-auto grid max-w-md grid-cols-4">
          {tabs.map((t) => {
            const active =
              t.to === "/order"
                ? pathname === "/order" || pathname === "/order/menu"
                : pathname.startsWith(t.to);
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
    </div>
  );
}
