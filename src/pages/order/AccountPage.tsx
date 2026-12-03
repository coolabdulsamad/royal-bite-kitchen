import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, ArrowRight, Bike, LogOut, MapPin, PackageOpen, RefreshCcw, Trash2, User } from "lucide-react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../api/router";
import { trpc } from "@/providers/trpc";
import { addToCart, saveCart, type CartLine } from "./cart";
import { signOutCustomer, useCustomer } from "./customer";
import { NOISE_BG, SHOP, formatShopNaira } from "./shopTheme";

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

/** Live statuses get the purple pulse chip; everything else is quiet ink. */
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

export const REORDER_NOTE_KEY = "rbk_shop_reorder_note";

/**
 * Customer account — phone + OTP sign-in, then order history with one-tap
 * reorder and a small self-service profile. No passwords anywhere.
 */
export default function AccountPage() {
  const [customer] = useCustomer();

  return (
    <div className="min-h-screen bg-[color:var(--shop-cream)] text-[color:var(--shop-ink)]" data-testid="account-page">
      <header
        className="px-5 py-6"
        style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-4">
          <Link to="/order" aria-label="Back to menu" data-testid="account-back">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-3xl uppercase tracking-tight">
            {customer ? "Your account" : "Sign in"}
          </h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-16 pt-6">
        {customer ? <AccountDashboard /> : <OtpSignIn />}
      </main>
    </div>
  );
}

// ──────────────────────────── OTP sign-in ────────────────────────────

function OtpSignIn() {
  const [, saveSession] = useCustomer();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [devCode, setDevCode] = useState("");
  const [error, setError] = useState("");

  const requestOtp = trpc.webshop.requestOtp.useMutation({
    onSuccess: (res) => {
      setError("");
      setStep("code");
      if (res.provider === "dev" && res.devCode) setDevCode(res.devCode);
    },
    onError: (err) => setError(err.message),
  });
  const verifyOtp = trpc.webshop.verifyOtp.useMutation({
    onSuccess: (res) => {
      saveSession({
        token: res.token,
        id: res.customer.id,
        name: res.customer.name,
        phone: res.customer.phone,
      });
    },
    onError: (err) => setError(err.message),
  });

  const phoneDigits = phone.replace(/\D/g, "");
  const phoneValid = phoneDigits.length >= 7 && phoneDigits.length <= 15;
  const codeValid = /^\d{6}$/.test(code.trim());

  return (
    <div className="mx-auto max-w-md" data-testid="otp-signin">
      <p className="text-sm leading-relaxed" style={{ color: SHOP.inkSoft }}>
        Sign in with your phone number to see your order history and reorder in one
        tap. We'll text you a 6-digit code — no password needed.
      </p>

      {step === "phone" ? (
        <div className="mt-8">
          <label htmlFor="otp-phone" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
            Phone number
          </label>
          <input
            id="otp-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0803 123 4567"
            inputMode="tel"
            autoComplete="tel"
            className="mt-1 w-full bg-transparent py-3 text-lg outline-none placeholder:opacity-40"
            style={{ borderBottom: `1px solid ${SHOP.line}` }}
            data-testid="otp-phone"
          />
          <button
            type="button"
            disabled={!phoneValid || requestOtp.isPending}
            onClick={() => requestOtp.mutate({ phone })}
            className="mt-6 flex w-full items-center justify-center gap-2 py-4 text-sm font-bold uppercase tracking-[0.25em] transition-opacity disabled:opacity-40"
            style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
            data-testid="otp-request"
          >
            {requestOtp.isPending ? "Sending code…" : "Send my code"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="mt-8">
          <label htmlFor="otp-code" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
            6-digit code · sent to {phone}
          </label>
          <input
            id="otp-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="••••••"
            inputMode="numeric"
            autoComplete="one-time-code"
            className="mt-1 w-full bg-transparent py-3 text-center text-2xl font-bold tracking-[0.5em] outline-none placeholder:opacity-30"
            style={{ borderBottom: `1px solid ${SHOP.line}` }}
            data-testid="otp-code"
          />
          {devCode && (
            <p className="mt-2 px-3 py-2 text-xs font-semibold" style={{ background: SHOP.orange, color: SHOP.cream }} data-testid="otp-devcode">
              Dev mode — no SMS provider configured. Your code is {devCode}.
            </p>
          )}
          <div className="mt-4">
            <label htmlFor="otp-name" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
              Your name (first visit only)
            </label>
            <input
              id="otp-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="What should we call you?"
              className="mt-1 w-full bg-transparent py-2.5 text-base outline-none placeholder:opacity-40"
              style={{ borderBottom: `1px solid ${SHOP.line}` }}
              data-testid="otp-name"
            />
          </div>
          <button
            type="button"
            disabled={!codeValid || verifyOtp.isPending}
            onClick={() =>
              verifyOtp.mutate({ phone, code: code.trim(), name: name.trim() || undefined })
            }
            className="mt-6 w-full py-4 text-sm font-bold uppercase tracking-[0.25em] transition-opacity disabled:opacity-40"
            style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
            data-testid="otp-verify"
          >
            {verifyOtp.isPending ? "Checking…" : "Sign in"}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep("phone");
              setCode("");
              setError("");
              setDevCode("");
            }}
            className="mt-3 w-full text-center text-xs uppercase tracking-[0.2em] underline underline-offset-4"
            data-testid="otp-change-phone"
          >
            Use a different number
          </button>
        </div>
      )}

      {error && (
        <p className="mt-5 px-3 py-2.5 text-sm font-semibold" style={{ background: SHOP.orange, color: SHOP.cream }} data-testid="otp-error">
          {error}
        </p>
      )}
    </div>
  );
}

// ──────────────────────────── Signed-in dashboard ────────────────────────────

function AccountDashboard() {
  const [customer, saveSession] = useCustomer();
  const navigate = useNavigate();
  const account = trpc.webshop.myAccount.useQuery(undefined, { retry: false });
  const ordersQuery = trpc.webshop.myOrders.useQuery({ limit: 20 }, { retry: false });

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(customer?.name ?? "");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const updateProfile = trpc.webshop.updateMyProfile.useMutation({
    onSuccess: (res) => {
      if (customer) saveSession({ ...customer, name: res.name || customer.name });
      setEditing(false);
      setNotice("Profile saved.");
      void account.refetch();
    },
    onError: (err) => setError(err.message),
  });

  const reorder = trpc.webshop.reorder.useMutation({
    onSuccess: (res) => {
      // Rebuild the cart from live-priced lines; dropped items go to checkout
      // as a one-time note so the customer sees exactly what changed.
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
    onError: (err) => setError(err.message),
  });

  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);

  // Phase 6 saved addresses — the checkout page offers to save after each
  // delivery; here the customer can prune the list.
  const utils = trpc.useUtils();
  const addressesQ = trpc.webshop.myAddresses.useQuery(undefined, { retry: false });
  const deleteAddress = trpc.webshop.deleteAddress.useMutation({
    onSuccess: () => {
      void utils.webshop.myAddresses.invalidate();
      setNotice("Address removed.");
    },
    onError: (err) => setError(err.message),
  });
  const addresses = addressesQ.data ?? [];

  return (
    <div data-testid="account-dashboard">
      {/* Profile card */}
      <section style={{ border: `1px solid ${SHOP.line}` }} data-testid="account-profile">
        <div
          className="flex items-center justify-between px-4 py-3"
          style={{ background: SHOP.ink, color: SHOP.cream }}
        >
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em]">
            <User className="h-4 w-4" />
            {account.data?.name ?? customer?.name}
          </p>
          <button
            type="button"
            onClick={() => signOutCustomer()}
            className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] opacity-80"
            data-testid="sign-out"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
        <div className="px-4 py-4">
          <p className="text-sm" style={{ color: SHOP.inkSoft }} data-testid="account-phone">
            {account.data?.phone ?? customer?.phone}
            {account.data ? ` · ${account.data.orderCount} order${account.data.orderCount === 1 ? "" : "s"}` : ""}
          </p>
          {!editing ? (
            <button
              type="button"
              onClick={() => {
                setEditing(true);
                setName(account.data?.name ?? customer?.name ?? "");
                setEmail(account.data?.email ?? "");
                setAddress(account.data?.address ?? "");
                setCity(account.data?.city ?? "");
              }}
              className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] underline underline-offset-4"
              data-testid="edit-profile"
            >
              Edit profile
            </button>
          ) : (
            <div className="mt-4 space-y-3" data-testid="profile-form">
              {(
                [
                  ["Name", name, setName, "profile-name"],
                  ["Email (optional)", email, setEmail, "profile-email"],
                  ["Address (optional)", address, setAddress, "profile-address"],
                  ["City (optional)", city, setCity, "profile-city"],
                ] as const
              ).map(([label, value, setter, testid]) => (
                <div key={testid}>
                  <label className="text-[11px] uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
                    {label}
                  </label>
                  <input
                    value={value}
                    onChange={(e) => setter(e.target.value)}
                    className="mt-0.5 w-full bg-transparent py-2 text-sm outline-none"
                    style={{ borderBottom: `1px solid ${SHOP.line}` }}
                    data-testid={testid}
                  />
                </div>
              ))}
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  disabled={name.trim().length < 2 || updateProfile.isPending}
                  onClick={() =>
                    updateProfile.mutate({
                      name: name.trim(),
                      email: email.trim(),
                      address: address.trim(),
                      city: city.trim(),
                    })
                  }
                  className="px-5 py-2.5 text-xs font-bold uppercase tracking-[0.2em] transition-opacity disabled:opacity-40"
                  style={{ background: SHOP.purple, color: SHOP.cream }}
                  data-testid="save-profile"
                >
                  {updateProfile.isPending ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2.5 text-xs uppercase tracking-[0.2em] underline underline-offset-4"
                  data-testid="cancel-profile"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {notice && (
        <p className="mt-4 text-sm font-semibold" style={{ color: SHOP.purple }} data-testid="account-notice">
          {notice}
        </p>
      )}
      {error && (
        <p className="mt-4 px-3 py-2.5 text-sm font-semibold" style={{ background: SHOP.orange, color: SHOP.cream }} data-testid="account-error">
          {error}
        </p>
      )}

      {/* Saved delivery addresses */}
      {addressesQ.data && addresses.length > 0 && (
        <section className="mt-8" style={{ border: `1px solid ${SHOP.line}` }} data-testid="account-addresses">
          <p
            className="flex items-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-[0.25em]"
            style={{ background: SHOP.ink, color: SHOP.cream }}
          >
            <MapPin className="h-4 w-4" />
            Saved addresses
          </p>
          <div className="divide-y" style={{ borderColor: SHOP.line }}>
            {addresses.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-3 px-4 py-3" data-testid={`address-row-${a.id}`}>
                <div className="min-w-0">
                  <p className="text-sm font-bold uppercase tracking-wide">{a.label}</p>
                  <p className="mt-0.5 break-words text-xs" style={{ color: SHOP.inkSoft }}>
                    {a.address}
                    {a.area ? ` · ${a.area}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteAddress.mutate({ addressId: a.id })}
                  disabled={deleteAddress.isPending}
                  aria-label={`Delete ${a.label}`}
                  className="mt-0.5 shrink-0 disabled:opacity-40"
                  style={{ color: SHOP.inkSoft }}
                  data-testid={`address-delete-${a.id}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <p className="px-4 pb-3 pt-1 text-[11px]" style={{ color: SHOP.inkSoft }}>
            Old orders keep their address — deleting only removes it from this list.
          </p>
        </section>
      )}

      {/* Order history */}
      <section className="mt-8" data-testid="account-orders">
        <p className="text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: SHOP.inkSoft }}>
          Your orders
        </p>
        {ordersQuery.isLoading && (
          <p className="py-10 text-center text-sm uppercase tracking-[0.25em]" style={{ color: SHOP.inkSoft }}>
            Loading…
          </p>
        )}
        {ordersQuery.data && orders.length === 0 && (
          <div className="py-12 text-center" data-testid="orders-empty">
            <PackageOpen className="mx-auto h-8 w-8" style={{ color: SHOP.inkSoft }} />
            <p className="mt-3 font-display text-2xl uppercase tracking-tight">No orders yet</p>
            <Link
              to="/order"
              className="mt-3 inline-block text-xs font-semibold uppercase tracking-[0.2em] underline underline-offset-4"
              style={{ color: SHOP.purple }}
            >
              Order something nice
            </Link>
          </div>
        )}
        <div>
          {orders.map((o) => (
            <OrderRow
              key={o.orderId}
              order={o}
              onReorder={() => reorder.mutate({ orderId: o.orderId })}
              reordering={reorder.isPending}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function OrderRow({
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
    <div className="py-4" style={{ borderBottom: `1px solid ${SHOP.line}` }} data-testid={`order-row-${order.orderNo}`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-bold uppercase tracking-wide">{order.orderNo}</p>
        <span
          className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] ${live ? "shop-status-live" : ""}`}
          style={
            order.status === "cancelled"
              ? { background: SHOP.orange, color: SHOP.cream }
              : live
                ? { background: SHOP.purple, color: SHOP.cream }
                : { border: `1px solid ${SHOP.line}`, color: SHOP.inkSoft }
          }
          data-testid={`order-status-${order.orderNo}`}
        >
          {orderStatusLabel(order)}
        </span>
      </div>
      <p className="mt-1 text-xs" style={{ color: SHOP.inkSoft }}>
        {formatPlaced(order.placedAt)} ·{" "}
        {order.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
      </p>
      {order.fulfillment === "delivery" && (
        <p
          className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em]"
          style={{ color: SHOP.purple }}
          data-testid={`order-delivery-${order.orderNo}`}
        >
          <Bike className="h-3 w-3" />
          Own-rider delivery
          {(order.deliveryFeeKobo ?? 0) > 0
            ? ` · fee ${formatShopNaira(order.deliveryFeeKobo ?? 0)}`
            : ""}
        </p>
      )}
      <div className="mt-2 flex items-center justify-between">
        <p className="text-sm font-extrabold">{formatShopNaira(order.totalKobo)}</p>
        <div className="flex gap-4">
          {live && (
            <Link
              to={`/order/track?no=${encodeURIComponent(order.orderNo)}`}
              className="text-xs font-semibold uppercase tracking-[0.2em] underline underline-offset-4"
              style={{ color: SHOP.purple }}
              data-testid={`track-${order.orderNo}`}
            >
              Track
            </Link>
          )}
          <button
            type="button"
            onClick={onReorder}
            disabled={reordering}
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] underline underline-offset-4 disabled:opacity-40"
            data-testid={`reorder-${order.orderNo}`}
          >
            <RefreshCcw className="h-3.5 w-3.5" />
            Order again
          </button>
        </div>
      </div>
    </div>
  );
}
