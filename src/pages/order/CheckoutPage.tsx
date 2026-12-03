import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowLeft,
  Banknote,
  Bike,
  Check,
  CreditCard,
  MapPin,
  Minus,
  Plus,
  Store,
  Trash2,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  cartTotalKobo,
  clearCart,
  lineTotalKobo,
  lineUnitKobo,
  setLineQty,
  useCart,
} from "./cart";
import { useCustomer } from "./customer";
import { REORDER_NOTE_KEY } from "./AccountPage";
import MapPicker, { type PickedLocation } from "./MapPicker";
import { APP, formatShopNaira } from "./shopTheme";

const LAST_ORDER_KEY = "rbk_shop_last_order";
/** Hand-off to the payment pages: reference + phone for auto-tracking. */
export const PENDING_PAY_KEY = "rbk_shop_pending_pay";

/**
 * Guest checkout. The idempotency key is regenerated whenever the CART
 * changes (same cart → same key → retries are safe; changed cart → new key
 * → no stale-order surprises). Signed-in customers get name/phone prefilled
 * and the phone locked to the account (the server takes the phone from the
 * token either way).
 *
 * Payment: "Pay on handover" (order first, pay at pickup / when the rider
 * arrives) or "Pay now" (Paystack first — the kitchen only sees the order
 * once the money lands).
 *
 * Delivery: the customer picks a zone (or "Other areas" at the default fee),
 * pins their exact location on a real map, and can reuse or save addresses.
 */
export default function CheckoutPage() {
  const [cart, setCart] = useCart();
  const [customer] = useCustomer();
  const navigate = useNavigate();
  const catalog = trpc.webshop.catalog.useQuery(undefined, { staleTime: 60_000 });

  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [payMethod, setPayMethod] = useState<"pickup" | "online">("pickup");
  // Pickup at the counter or our own rider brings it to you.
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  // null zone = "Other areas" priced at the catalog default fee.
  const [zoneId, setZoneId] = useState<number | null>(null);
  const [address, setAddress] = useState("");
  const [saveAddress, setSaveAddress] = useState(false);
  const [addressLabel, setAddressLabel] = useState("");
  // Saved address chosen from the account list (null = typing a fresh one).
  const [savedAddressId, setSavedAddressId] = useState<number | null>(null);
  // Exact pin from the map (informational — goes out with the address text).
  const [pin, setPin] = useState<PickedLocation | null>(null);
  // One-time note from "order again" when some items could not be re-added.
  const [reorderNote] = useState(() => {
    try {
      const note = sessionStorage.getItem(REORDER_NOTE_KEY);
      if (note) sessionStorage.removeItem(REORDER_NOTE_KEY);
      return note ?? "";
    } catch {
      return "";
    }
  });

  // Saved addresses only exist for signed-in customers.
  const addressesQ = trpc.webshop.myAddresses.useQuery(undefined, {
    enabled: Boolean(customer),
  });
  const savedAddresses = addressesQ.data ?? [];

  function pickSavedAddress(id: number | null) {
    setSavedAddressId(id);
    if (id === null) return;
    const found = savedAddresses.find((a) => a.id === id);
    if (found) setAddress(found.address);
  }

  function onMapPick(loc: PickedLocation) {
    setPin(loc);
    // Reverse-geocoded address becomes the base; the rider note lets the
    // customer add house number / landmark details on top.
    if (loc.address) {
      setAddress(loc.address);
      setSavedAddressId(null);
    }
  }

  const lines = useMemo(() => cart, [cart]);

  // One key per CART, not per mount: retries of the same checkout reuse it
  // (server answers idempotently), but any cart edit starts a fresh key so a
  // paid/placed order can never be accidentally resurrected with new items.
  const cartSig = JSON.stringify(
    lines.map((l) => [l.itemId, l.quantity, l.modifiers.map((m) => m.optionId)]),
  );
  const idempotencyKey = useMemo(() => `web-${crypto.randomUUID()}`, [cartSig]);

  const placeOrder = trpc.webshop.placeOrder.useMutation({
    onSuccess: (res) => {
      sessionStorage.setItem(
        LAST_ORDER_KEY,
        JSON.stringify({ orderNo: res.orderNo, phone }),
      );
      clearCart();
      navigate(`/order/track?no=${encodeURIComponent(res.orderNo)}`);
    },
    onError: (err) => setError(err.message),
  });

  const initPayment = trpc.webshop.initPayment.useMutation({
    onSuccess: (res) => {
      try {
        sessionStorage.setItem(
          PENDING_PAY_KEY,
          JSON.stringify({ reference: res.reference, phone }),
        );
      } catch {
        /* sessionStorage unavailable — the confirm page falls back fine */
      }
      if (res.status === "paid" || (!res.authorizationUrl && res.mode !== "dev")) {
        navigate(`/order/pay/confirm?reference=${encodeURIComponent(res.reference)}`);
        return;
      }
      if (res.mode === "live" && res.authorizationUrl) {
        window.location.href = res.authorizationUrl;
        return;
      }
      navigate(`/order/pay/dev?ref=${encodeURIComponent(res.reference)}`);
    },
    onError: (err) => setError(err.message),
  });

  const subtotal = cartTotalKobo(cart);
  const minOrder = catalog.data?.minOrderKobo ?? 0;
  const belowMin = minOrder > 0 && subtotal < minOrder;
  const onlineAvailable = catalog.data?.payments.online ?? false;

  // Delivery facts from the catalog — zones carry their own fee; the
  // default fee covers "Other areas". The server re-resolves the fee, so
  // the number shown here is informational, never authoritative.
  const deliveryInfo = catalog.data?.delivery ?? null;
  const deliveryAvailable =
    (catalog.data?.deliveryEnabled ?? false) &&
    (deliveryInfo?.enabled ?? false);
  const pickupAvailable = catalog.data?.pickupEnabled ?? true;
  const zones = deliveryInfo?.zones ?? [];
  const chosenZone = zoneId === null ? null : (zones.find((z) => z.id === zoneId) ?? null);
  const deliveryFeeKobo =
    fulfillment === "delivery"
      ? chosenZone
        ? chosenZone.feeKobo
        : (deliveryInfo?.defaultFeeKobo ?? 0)
      : 0;
  const total = subtotal + deliveryFeeKobo;

  const phoneDigits = phone.replace(/\D/g, "");
  const phoneValid = phoneDigits.length >= 7 && phoneDigits.length <= 15;
  const nameValid = name.trim().length >= 2;
  const addressValid = fulfillment !== "delivery" || address.trim().length >= 10;
  const pending = placeOrder.isPending || initPayment.isPending;
  const canPlace =
    cart.length > 0 &&
    nameValid &&
    phoneValid &&
    addressValid &&
    !belowMin &&
    !pending;

  function submit() {
    setError("");
    if (!canPlace) return;
    const payload = {
      idempotencyKey,
      customerName: name.trim(),
      customerPhone: phone,
      notes: notes.trim() || undefined,
      fulfillment,
      ...(fulfillment === "delivery"
        ? {
            deliveryAddress: address.trim(),
            deliveryZoneId: zoneId,
            // Saving only makes sense for a signed-in customer typing a
            // fresh address — saved ones are already on the account.
            saveAddress: Boolean(customer) && savedAddressId === null && saveAddress,
            addressLabel: addressLabel.trim() || undefined,
          }
        : {}),
      items: lines.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        optionIds: l.modifiers.map((m) => m.optionId),
      })),
    };
    if (payMethod === "online" && onlineAvailable) {
      initPayment.mutate(payload);
    } else {
      placeOrder.mutate(payload);
    }
  }

  const payNow = payMethod === "online" && onlineAvailable;

  return (
    <div className="min-h-screen" style={{ background: APP.cream, color: APP.ink }} data-testid="checkout-page">
      {/* Header */}
      <header className="sticky top-0 z-20" style={{ background: APP.night, color: APP.cream }}>
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-4 md:px-8">
          <Link to="/order/cart" aria-label="Back to cart" data-testid="checkout-back">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-2xl">Checkout</h1>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16 pt-5 md:px-8">
        {lines.length === 0 ? (
          <div className="py-16 text-center" data-testid="checkout-empty">
            <p className="font-display text-2xl" style={{ color: APP.night }}>
              Your tray is empty
            </p>
            <Link
              to="/order"
              className="mt-4 inline-block rounded-full px-6 py-3 text-sm font-bold text-white"
              style={{ background: APP.purple }}
            >
              Browse the menu
            </Link>
          </div>
        ) : (
          <div className="lg:grid lg:grid-cols-[380px_1fr] lg:gap-8">
            <div className="lg:sticky lg:top-24 lg:self-start">
            {/* Order lines */}
            <section
              className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
              data-testid="checkout-lines"
            >
              {lines.map((l) => (
                <div
                  key={l.key}
                  className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                  data-testid={`checkout-line-${l.itemId}`}
                >
                  <div className="flex-1">
                    <p className="text-sm font-bold" style={{ color: APP.night }}>{l.name}</p>
                    {l.modifiers.length > 0 && (
                      <p className="mt-0.5 text-xs" style={{ color: APP.inkSoft }}>
                        {l.modifiers.map((m) => m.option).join(", ")}
                      </p>
                    )}
                    <p className="mt-1 text-[11px]" style={{ color: APP.inkSoft }}>
                      {formatShopNaira(lineUnitKobo(l))} each
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="flex h-6 w-6 items-center justify-center rounded-full"
                      style={{ background: APP.cream }}
                      onClick={() => setCart(setLineQty(lines, l.key, l.quantity - 1))}
                      aria-label="Less"
                      data-testid={`line-minus-${l.itemId}`}
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center text-sm font-bold">{l.quantity}</span>
                    <button
                      type="button"
                      className="flex h-6 w-6 items-center justify-center rounded-full text-white"
                      style={{ background: APP.orange }}
                      onClick={() => setCart(setLineQty(lines, l.key, l.quantity + 1))}
                      aria-label="More"
                      data-testid={`line-plus-${l.itemId}`}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="w-16 pt-0.5 text-right text-sm font-bold" style={{ color: APP.purple }}>
                    {formatShopNaira(lineTotalKobo(l))}
                  </p>
                  <button
                    type="button"
                    className="pt-1"
                    onClick={() => setCart(setLineQty(lines, l.key, 0))}
                    aria-label={`Remove ${l.name}`}
                    data-testid={`line-remove-${l.itemId}`}
                  >
                    <Trash2 className="h-4 w-4" style={{ color: APP.inkSoft }} />
                  </button>
                </div>
              ))}

              {/* Totals */}
              <div className="mt-3 space-y-1 border-t pt-3" style={{ borderColor: APP.cream }}>
                <div className="flex items-center justify-between text-sm">
                  <span style={{ color: APP.inkSoft }}>Food subtotal</span>
                  <span className="font-semibold">{formatShopNaira(subtotal)}</span>
                </div>
                {fulfillment === "delivery" && (
                  <div className="flex items-center justify-between text-sm" data-testid="delivery-fee-row">
                    <span style={{ color: APP.inkSoft }}>
                      Delivery · {chosenZone ? chosenZone.name : "Other areas"}
                    </span>
                    <span className="font-semibold">{formatShopNaira(deliveryFeeKobo)}</span>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-1">
                  <span className="min-w-0 max-w-[55%] text-xs font-bold uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                    {payNow
                      ? "Total · pay now online"
                      : fulfillment === "delivery"
                        ? "Total · pay when the rider arrives"
                        : "Total · pay at pickup"}
                  </span>
                  <span className="font-display text-2xl" style={{ color: APP.night }} data-testid="checkout-total">
                    {formatShopNaira(total)}
                  </span>
                </div>
              </div>
              {belowMin && (
                <p className="mt-2 text-sm font-semibold" style={{ color: APP.orange }} data-testid="min-order-note">
                  Minimum order is {formatShopNaira(minOrder)} — add{" "}
                  {formatShopNaira(minOrder - subtotal)} more.
                </p>
              )}
            </section>
            </div>

            <div>
            {/* Fulfillment — pickup at the counter or our own rider */}
            {pickupAvailable && deliveryAvailable && (
              <section className="mt-5" data-testid="fulfillment-picker">
                <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
                  How do you want your order?
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFulfillment("pickup")}
                    className="rounded-2xl p-4 text-left transition-colors"
                    style={{
                      border: `2px solid ${fulfillment === "pickup" ? APP.purple : "transparent"}`,
                      background: "#fff",
                      boxShadow: "0 2px 10px rgba(36,16,51,0.06)",
                    }}
                    data-testid="fulfillment-pickup"
                  >
                    <Store className="h-5 w-5" style={{ color: fulfillment === "pickup" ? APP.purple : APP.inkSoft }} />
                    <p className="mt-2 text-sm font-bold" style={{ color: APP.night }}>Pickup</p>
                    <p className="mt-1 text-[11px] leading-snug" style={{ color: APP.inkSoft }}>
                      Collect at {catalog.data?.businessName ?? "the counter"} — no fee.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillment("delivery")}
                    className="rounded-2xl p-4 text-left transition-colors"
                    style={{
                      border: `2px solid ${fulfillment === "delivery" ? APP.purple : "transparent"}`,
                      background: "#fff",
                      boxShadow: "0 2px 10px rgba(36,16,51,0.06)",
                    }}
                    data-testid="fulfillment-delivery"
                  >
                    <Bike className="h-5 w-5" style={{ color: fulfillment === "delivery" ? APP.purple : APP.inkSoft }} />
                    <p className="mt-2 text-sm font-bold" style={{ color: APP.night }}>Delivery</p>
                    <p className="mt-1 text-[11px] leading-snug" style={{ color: APP.inkSoft }}>
                      Our own rider brings it to your door.
                    </p>
                  </button>
                </div>

                {/* Zone picker + map + address — only when delivering */}
                {fulfillment === "delivery" && (
                  <div className="mt-4 space-y-4" data-testid="delivery-details">
                    {/* Zones as selectable cards */}
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
                        Delivery area
                      </p>
                      <div className="mt-2 space-y-2" data-testid="checkout-zone">
                        {zones.map((z) => {
                          const active = zoneId === z.id;
                          return (
                            <button
                              key={z.id}
                              type="button"
                              onClick={() => setZoneId(active ? null : z.id)}
                              className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-left"
                              style={{
                                border: `2px solid ${active ? APP.purple : "transparent"}`,
                                background: "#fff",
                                boxShadow: "0 2px 10px rgba(36,16,51,0.05)",
                              }}
                              data-testid={`zone-${z.id}`}
                            >
                              <span className="flex items-center gap-2 text-sm font-semibold" style={{ color: APP.night }}>
                                {active && <Check className="h-4 w-4" style={{ color: APP.purple }} />}
                                {z.name}
                              </span>
                              <span className="text-sm font-bold" style={{ color: APP.purple }}>
                                {formatShopNaira(z.feeKobo)}
                              </span>
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setZoneId(null)}
                          className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-left"
                          style={{
                            border: `2px solid ${zoneId === null ? APP.purple : "transparent"}`,
                            background: "#fff",
                            boxShadow: "0 2px 10px rgba(36,16,51,0.05)",
                          }}
                          data-testid="zone-other"
                        >
                          <span className="flex items-center gap-2 text-sm font-semibold" style={{ color: APP.night }}>
                            {zoneId === null && <Check className="h-4 w-4" style={{ color: APP.purple }} />}
                            Other areas
                          </span>
                          <span className="text-sm font-bold" style={{ color: APP.purple }}>
                            {formatShopNaira(deliveryInfo?.defaultFeeKobo ?? 0)}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Real map — pin the exact location */}
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
                        Pin your exact location
                      </p>
                      <MapPicker onPick={onMapPick} />
                    </div>

                    {/* Saved addresses as chips */}
                    {customer && savedAddresses.length > 0 && (
                      <div data-testid="checkout-saved-address">
                        <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
                          Saved addresses
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {savedAddresses.map((a) => {
                            const active = savedAddressId === a.id;
                            return (
                              <button
                                key={a.id}
                                type="button"
                                onClick={() => pickSavedAddress(active ? null : a.id)}
                                className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold"
                                style={{
                                  background: active ? APP.purple : "#fff",
                                  color: active ? "#fff" : APP.ink,
                                  border: `1px solid ${active ? APP.purple : APP.cream}`,
                                }}
                                data-testid={`saved-address-${a.id}`}
                              >
                                <MapPin className="h-3 w-3" />
                                {a.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Address text */}
                    <div>
                      <label htmlFor="co-address" className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
                        Delivery address
                      </label>
                      <textarea
                        id="co-address"
                        value={address}
                        onChange={(e) => {
                          setAddress(e.target.value);
                          // Editing the text manually breaks the link to a saved address.
                          if (savedAddressId !== null) setSavedAddressId(null);
                        }}
                        rows={2}
                        maxLength={255}
                        placeholder="House number, street, landmark — the rider needs enough detail to find you"
                        className="mt-2 w-full resize-none rounded-xl bg-white px-4 py-3 text-sm outline-none placeholder:opacity-40"
                        style={{ border: `1px solid ${APP.cream}`, boxShadow: "0 2px 10px rgba(36,16,51,0.05)" }}
                        data-testid="checkout-address"
                      />
                      {!addressValid && (
                        <p className="mt-1 text-[11px] font-semibold" style={{ color: APP.orange }}>
                          Please give a fuller address so the rider can find you.
                        </p>
                      )}
                      {pin && (
                        <p className="mt-1 text-[11px]" style={{ color: APP.inkSoft }} data-testid="pin-note">
                          Pin set at {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)} — the rider gets this exact spot.
                        </p>
                      )}
                    </div>

                    {/* Save-address toggle */}
                    {customer && savedAddressId === null && address.trim().length >= 10 && (
                      <div className="flex flex-wrap items-center gap-3" data-testid="save-address-row">
                        <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                          <input
                            type="checkbox"
                            checked={saveAddress}
                            onChange={(e) => setSaveAddress(e.target.checked)}
                            className="h-4 w-4 accent-[#9333EA]"
                            data-testid="checkout-save-address"
                          />
                          Save this address
                        </label>
                        {saveAddress && (
                          <input
                            value={addressLabel}
                            onChange={(e) => setAddressLabel(e.target.value)}
                            maxLength={40}
                            placeholder="Label, e.g. Home or Office"
                            className="min-w-40 flex-1 rounded-lg bg-white px-3 py-2 text-sm outline-none placeholder:opacity-40"
                            style={{ border: `1px solid ${APP.cream}` }}
                            data-testid="checkout-address-label"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Payment method — only when online payments are switched on */}
            {onlineAvailable && (
              <section className="mt-6" data-testid="payment-method">
                <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
                  How do you want to pay?
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPayMethod("pickup")}
                    className="rounded-2xl p-4 text-left transition-colors"
                    style={{
                      border: `2px solid ${payMethod === "pickup" ? APP.purple : "transparent"}`,
                      background: "#fff",
                      boxShadow: "0 2px 10px rgba(36,16,51,0.06)",
                    }}
                    data-testid="pay-method-pickup"
                  >
                    <Banknote className="h-5 w-5" style={{ color: payMethod === "pickup" ? APP.purple : APP.inkSoft }} />
                    <p className="mt-2 text-sm font-bold" style={{ color: APP.night }}>
                      {fulfillment === "delivery" ? "Pay on delivery" : "Pay at pickup"}
                    </p>
                    <p className="mt-1 text-[11px] leading-snug" style={{ color: APP.inkSoft }}>
                      {fulfillment === "delivery"
                        ? "Cash or transfer when the rider arrives."
                        : "Cash or transfer when you collect."}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayMethod("online")}
                    className="rounded-2xl p-4 text-left transition-colors"
                    style={{
                      border: `2px solid ${payMethod === "online" ? APP.purple : "transparent"}`,
                      background: "#fff",
                      boxShadow: "0 2px 10px rgba(36,16,51,0.06)",
                    }}
                    data-testid="pay-method-online"
                  >
                    <CreditCard className="h-5 w-5" style={{ color: payMethod === "online" ? APP.purple : APP.inkSoft }} />
                    <p className="mt-2 text-sm font-bold" style={{ color: APP.night }}>Pay now</p>
                    <p className="mt-1 text-[11px] leading-snug" style={{ color: APP.inkSoft }}>
                      Card, transfer or USSD — goes straight to the kitchen, paid.
                    </p>
                  </button>
                </div>
              </section>
            )}

            {/* Details */}
            <section className="mt-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
                Your details
              </p>
              {reorderNote && (
                <p className="mt-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-white" style={{ background: APP.orange }} data-testid="reorder-note">
                  {reorderNote}
                </p>
              )}
              {customer && (
                <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.15em]" style={{ color: APP.purple }} data-testid="checkout-signed-in">
                  Signed in as {customer.name} — this order goes to your account
                </p>
              )}
              <div className="mt-3 space-y-3">
                <div>
                  <label htmlFor="co-name" className="text-[11px] uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                    Name
                  </label>
                  <input
                    id="co-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Who do we call when it's ready?"
                    className="mt-1 w-full rounded-xl bg-white px-4 py-3 text-sm outline-none placeholder:opacity-40"
                    style={{ border: `1px solid ${APP.cream}`, boxShadow: "0 2px 10px rgba(36,16,51,0.05)" }}
                    data-testid="checkout-name"
                  />
                </div>
                <div>
                  <label htmlFor="co-phone" className="text-[11px] uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                    Phone number
                  </label>
                  <input
                    id="co-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0803 123 4567"
                    inputMode="tel"
                    readOnly={Boolean(customer)}
                    className="mt-1 w-full rounded-xl bg-white px-4 py-3 text-sm outline-none placeholder:opacity-40 read-only:opacity-50"
                    style={{ border: `1px solid ${APP.cream}`, boxShadow: "0 2px 10px rgba(36,16,51,0.05)" }}
                    data-testid="checkout-phone"
                  />
                  <p className="mt-1 text-[11px]" style={{ color: APP.inkSoft }}>
                    {customer
                      ? "This is your account number — sign out to order with a different one."
                      : "You'll use this number to track your order."}
                  </p>
                </div>
                <div>
                  <label htmlFor="co-notes" className="text-[11px] uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                    Notes for the kitchen (optional)
                  </label>
                  <textarea
                    id="co-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    maxLength={500}
                    placeholder="Less pepper, no onions…"
                    className="mt-1 w-full resize-none rounded-xl bg-white px-4 py-3 text-sm outline-none placeholder:opacity-40"
                    style={{ border: `1px solid ${APP.cream}`, boxShadow: "0 2px 10px rgba(36,16,51,0.05)" }}
                    data-testid="checkout-notes"
                  />
                </div>
              </div>
            </section>

            {error && (
              <p className="mt-5 rounded-xl px-3 py-2.5 text-sm font-semibold text-white" style={{ background: APP.orange }} data-testid="checkout-error">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={submit}
              disabled={!canPlace}
              className="mt-7 w-full rounded-full py-4 text-sm font-bold uppercase tracking-[0.18em] text-white shadow-lg transition-opacity disabled:opacity-40"
              style={{ background: APP.orange }}
              data-testid="place-order"
            >
              {pending
                ? payNow
                  ? "Starting payment…"
                  : "Placing your order…"
                : payNow
                  ? `Pay now · ${formatShopNaira(total)}`
                  : `Place order · ${formatShopNaira(total)}`}
            </button>
            <p className="mt-3 text-center text-[11px]" style={{ color: APP.inkSoft }}>
              {deliveryAvailable
                ? onlineAvailable
                  ? "Pickup or our own-rider delivery — pay online or on handover."
                  : "Pickup or our own-rider delivery — pay on handover."
                : onlineAvailable
                  ? "Pickup only for now — pay online or when you collect."
                  : "Pickup only for now — pay when you collect."}
            </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
