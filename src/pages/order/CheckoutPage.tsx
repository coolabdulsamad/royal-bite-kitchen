import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, Bike, MapPin, Minus, Plus, Trash2 } from "lucide-react";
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
import { NOISE_BG, SHOP, formatShopNaira } from "./shopTheme";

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
 * v43: when online payments are enabled the customer chooses "Pay at pickup"
 * (order first, pay at the counter) or "Pay now" (Paystack first — the
 * kitchen only sees the order once the money lands).
 *
 * Phase 6: when own delivery is enabled the customer picks pickup or our own
 * rider, chooses a delivery zone (or "Other areas" at the default fee), and
 * enters an address — signed-in customers can reuse or save addresses.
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
  // Phase 6: pickup at the counter or our own rider brings it to you.
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  // null zone = "Other areas" priced at the catalog default fee.
  const [zoneId, setZoneId] = useState<number | null>(null);
  const [address, setAddress] = useState("");
  const [saveAddress, setSaveAddress] = useState(false);
  const [addressLabel, setAddressLabel] = useState("");
  // Saved address chosen from the account list (null = typing a fresh one).
  const [savedAddressId, setSavedAddressId] = useState<number | null>(null);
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
      if (res.status === "paid" || !res.authorizationUrl && res.mode !== "dev") {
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

  return (
    <div className="min-h-screen bg-[color:var(--shop-cream)] text-[color:var(--shop-ink)]" data-testid="checkout-page">
      <header
        className="px-5 py-6"
        style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-4">
          <Link to="/order" aria-label="Back to menu" data-testid="checkout-back">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-3xl uppercase tracking-tight">Your order</h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-16 pt-6">
        {lines.length === 0 ? (
          <div className="py-16 text-center" data-testid="checkout-empty">
            <p className="font-display text-3xl uppercase tracking-tight">Your tray is empty</p>
            <Link
              to="/order"
              className="mt-4 inline-block text-sm font-semibold uppercase tracking-[0.2em] underline underline-offset-4"
              style={{ color: SHOP.purple }}
            >
              Browse the menu
            </Link>
          </div>
        ) : (
          <>
            {/* Order lines */}
            <div style={{ borderTop: `1px solid ${SHOP.line}` }} data-testid="checkout-lines">
              {lines.map((l) => (
                <div
                  key={l.key}
                  className="flex items-start gap-3 py-4"
                  style={{ borderBottom: `1px solid ${SHOP.line}` }}
                  data-testid={`checkout-line-${l.itemId}`}
                >
                  <div className="flex-1">
                    <p className="text-sm font-bold uppercase tracking-wide">{l.name}</p>
                    {l.modifiers.length > 0 && (
                      <p className="mt-0.5 text-xs" style={{ color: SHOP.inkSoft }}>
                        {l.modifiers.map((m) => m.option).join(", ")}
                      </p>
                    )}
                    <p className="mt-1 text-xs" style={{ color: SHOP.inkSoft }}>
                      {formatShopNaira(lineUnitKobo(l))} each
                    </p>
                  </div>
                  <div className="flex items-center" style={{ border: `1px solid ${SHOP.line}` }}>
                    <button
                      type="button"
                      className="px-2.5 py-1.5"
                      onClick={() => setCart(setLineQty(lines, l.key, l.quantity - 1))}
                      aria-label="Less"
                      data-testid={`line-minus-${l.itemId}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-7 text-center text-sm font-semibold">{l.quantity}</span>
                    <button
                      type="button"
                      className="px-2.5 py-1.5"
                      onClick={() => setCart(setLineQty(lines, l.key, l.quantity + 1))}
                      aria-label="More"
                      data-testid={`line-plus-${l.itemId}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="w-20 pt-1.5 text-right text-sm font-extrabold">
                    {formatShopNaira(lineTotalKobo(l))}
                  </p>
                  <button
                    type="button"
                    className="pt-1.5"
                    onClick={() => setCart(setLineQty(lines, l.key, 0))}
                    aria-label={`Remove ${l.name}`}
                    data-testid={`line-remove-${l.itemId}`}
                  >
                    <Trash2 className="h-4 w-4" style={{ color: SHOP.inkSoft }} />
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-1">
              <div className="flex items-center justify-between text-sm">
                <p style={{ color: SHOP.inkSoft }}>Food subtotal</p>
                <p className="font-semibold">{formatShopNaira(subtotal)}</p>
              </div>
              {fulfillment === "delivery" && (
                <div className="flex items-center justify-between text-sm" data-testid="delivery-fee-row">
                  <p style={{ color: SHOP.inkSoft }}>
                    Delivery · {chosenZone ? chosenZone.name : "Other areas"}
                  </p>
                  <p className="font-semibold">{formatShopNaira(deliveryFeeKobo)}</p>
                </div>
              )}
              <div className="flex items-center justify-between pt-1">
                <p className="text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: SHOP.inkSoft }}>
                  {payMethod === "online" && onlineAvailable ? "Total · pay now online" : fulfillment === "delivery" ? "Total · pay when the rider arrives" : "Total · pay at pickup"}
                </p>
                <p className="font-display text-3xl" data-testid="checkout-total">
                  {formatShopNaira(total)}
                </p>
              </div>
            </div>
            {belowMin && (
              <p className="mt-2 text-sm font-semibold" style={{ color: SHOP.orange }} data-testid="min-order-note">
                Minimum order is {formatShopNaira(minOrder)} — add{" "}
                {formatShopNaira(minOrder - subtotal)} more.
              </p>
            )}

            {/* Fulfillment — pickup at the counter or our own rider */}
            {pickupAvailable && deliveryAvailable && (
              <div className="mt-8" data-testid="fulfillment-picker">
                <p className="text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: SHOP.inkSoft }}>
                  How do you want your order?
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setFulfillment("pickup")}
                    className="px-4 py-4 text-left transition-colors"
                    style={{
                      border: `1px solid ${fulfillment === "pickup" ? SHOP.purple : SHOP.line}`,
                      background: fulfillment === "pickup" ? `${SHOP.purple}14` : "transparent",
                    }}
                    data-testid="fulfillment-pickup"
                  >
                    <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide">
                      <MapPin className="h-4 w-4" /> Pickup
                    </p>
                    <p className="mt-1 text-xs" style={{ color: SHOP.inkSoft }}>
                      You collect at {catalog.data?.businessName ?? "the counter"} — no delivery fee.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillment("delivery")}
                    className="px-4 py-4 text-left transition-colors"
                    style={{
                      border: `1px solid ${fulfillment === "delivery" ? SHOP.purple : SHOP.line}`,
                      background: fulfillment === "delivery" ? `${SHOP.purple}14` : "transparent",
                    }}
                    data-testid="fulfillment-delivery"
                  >
                    <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide">
                      <Bike className="h-4 w-4" /> Delivery
                    </p>
                    <p className="mt-1 text-xs" style={{ color: SHOP.inkSoft }}>
                      Our own rider brings it to your door.
                    </p>
                  </button>
                </div>

                {/* Zone picker + address — only when delivering */}
                {fulfillment === "delivery" && (
                  <div className="mt-4 space-y-4" data-testid="delivery-details">
                    <div>
                      <label htmlFor="co-zone" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
                        Delivery area
                      </label>
                      <select
                        id="co-zone"
                        value={zoneId === null ? "" : String(zoneId)}
                        onChange={(e) =>
                          setZoneId(e.target.value === "" ? null : Number(e.target.value))
                        }
                        className="mt-1 w-full bg-transparent py-2.5 text-base outline-none"
                        style={{ borderBottom: `1px solid ${SHOP.line}` }}
                        data-testid="checkout-zone"
                      >
                        <option value="">
                          Other areas — {formatShopNaira(deliveryInfo?.defaultFeeKobo ?? 0)}
                        </option>
                        {zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name} — {formatShopNaira(z.feeKobo)}
                          </option>
                        ))}
                      </select>
                    </div>
                    {customer && savedAddresses.length > 0 && (
                      <div>
                        <label htmlFor="co-saved-address" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
                          Use a saved address
                        </label>
                        <select
                          id="co-saved-address"
                          value={savedAddressId === null ? "" : String(savedAddressId)}
                          onChange={(e) =>
                            pickSavedAddress(e.target.value === "" ? null : Number(e.target.value))
                          }
                          className="mt-1 w-full bg-transparent py-2.5 text-base outline-none"
                          style={{ borderBottom: `1px solid ${SHOP.line}` }}
                          data-testid="checkout-saved-address"
                        >
                          <option value="">Type a new address…</option>
                          {savedAddresses.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.label} — {a.address}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label htmlFor="co-address" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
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
                        className="mt-1 w-full resize-none bg-transparent py-2.5 text-base outline-none placeholder:opacity-40"
                        style={{ borderBottom: `1px solid ${SHOP.line}` }}
                        data-testid="checkout-address"
                      />
                      {!addressValid && (
                        <p className="mt-1 text-[11px] font-semibold" style={{ color: SHOP.orange }}>
                          Please give a fuller address so the rider can find you.
                        </p>
                      )}
                    </div>
                    {customer && savedAddressId === null && address.trim().length >= 10 && (
                      <div className="flex flex-wrap items-center gap-3" data-testid="save-address-row">
                        <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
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
                            className="min-w-40 flex-1 bg-transparent py-1.5 text-sm outline-none placeholder:opacity-40"
                            style={{ borderBottom: `1px solid ${SHOP.line}` }}
                            data-testid="checkout-address-label"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Payment method — only when online payments are switched on */}
            {onlineAvailable && (
              <div className="mt-8" data-testid="payment-method">
                <p className="text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: SHOP.inkSoft }}>
                  How do you want to pay?
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPayMethod("pickup")}
                    className="px-4 py-4 text-left transition-colors"
                    style={{
                      border: `1px solid ${payMethod === "pickup" ? SHOP.purple : SHOP.line}`,
                      background: payMethod === "pickup" ? `${SHOP.purple}14` : "transparent",
                    }}
                    data-testid="pay-method-pickup"
                  >
                    <p className="text-sm font-bold uppercase tracking-wide">
                      {fulfillment === "delivery" ? "Pay on delivery" : "Pay at pickup"}
                    </p>
                    <p className="mt-1 text-xs" style={{ color: SHOP.inkSoft }}>
                      {fulfillment === "delivery"
                        ? "Order now, pay cash or transfer when the rider arrives."
                        : "Order now, pay cash or transfer when you collect."}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayMethod("online")}
                    className="px-4 py-4 text-left transition-colors"
                    style={{
                      border: `1px solid ${payMethod === "online" ? SHOP.purple : SHOP.line}`,
                      background: payMethod === "online" ? `${SHOP.purple}14` : "transparent",
                    }}
                    data-testid="pay-method-online"
                  >
                    <p className="text-sm font-bold uppercase tracking-wide">Pay now</p>
                    <p className="mt-1 text-xs" style={{ color: SHOP.inkSoft }}>
                      Card, bank transfer or USSD — your order goes straight to the kitchen, already paid.
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* Details */}
            <div className="mt-8">
              <p className="text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: SHOP.inkSoft }}>
                Your details
              </p>
              {reorderNote && (
                <p className="mt-3 px-3 py-2.5 text-xs font-semibold" style={{ background: SHOP.orange, color: SHOP.cream }} data-testid="reorder-note">
                  {reorderNote}
                </p>
              )}
              {customer && (
                <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.15em]" style={{ color: SHOP.purple }} data-testid="checkout-signed-in">
                  Signed in as {customer.name} — this order goes to your account
                </p>
              )}
              <div className="mt-3 space-y-4">
                <div>
                  <label htmlFor="co-name" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
                    Name
                  </label>
                  <input
                    id="co-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Who do we call when it's ready?"
                    className="mt-1 w-full bg-transparent py-2.5 text-base outline-none placeholder:opacity-40"
                    style={{ borderBottom: `1px solid ${SHOP.line}` }}
                    data-testid="checkout-name"
                  />
                </div>
                <div>
                  <label htmlFor="co-phone" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
                    Phone number
                  </label>
                  <input
                    id="co-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0803 123 4567"
                    inputMode="tel"
                    readOnly={Boolean(customer)}
                    className="mt-1 w-full bg-transparent py-2.5 text-base outline-none placeholder:opacity-40 read-only:opacity-50"
                    style={{ borderBottom: `1px solid ${SHOP.line}` }}
                    data-testid="checkout-phone"
                  />
                  <p className="mt-1 text-[11px]" style={{ color: SHOP.inkSoft }}>
                    {customer
                      ? "This is your account number — sign out to order with a different one."
                      : "You'll use this number to track your order."}
                  </p>
                </div>
                <div>
                  <label htmlFor="co-notes" className="text-xs uppercase tracking-[0.15em]" style={{ color: SHOP.inkSoft }}>
                    Notes for the kitchen (optional)
                  </label>
                  <textarea
                    id="co-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    maxLength={500}
                    placeholder="Less pepper, no onions…"
                    className="mt-1 w-full resize-none bg-transparent py-2.5 text-base outline-none placeholder:opacity-40"
                    style={{ borderBottom: `1px solid ${SHOP.line}` }}
                    data-testid="checkout-notes"
                  />
                </div>
              </div>
            </div>

            {error && (
              <p className="mt-5 px-3 py-2.5 text-sm font-semibold" style={{ background: SHOP.orange, color: SHOP.cream }} data-testid="checkout-error">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={submit}
              disabled={!canPlace}
              className="mt-8 w-full py-4 text-sm font-bold uppercase tracking-[0.25em] transition-opacity disabled:opacity-40"
              style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
              data-testid="place-order"
            >
              {pending
                ? payMethod === "online" && onlineAvailable
                  ? "Starting payment…"
                  : "Placing your order…"
                : payMethod === "online" && onlineAvailable
                  ? `Pay now · ${formatShopNaira(total)}`
                  : `Place order · ${formatShopNaira(total)}`}
            </button>
            <p className="mt-3 text-center text-[11px]" style={{ color: SHOP.inkSoft }}>
              {deliveryAvailable
                ? onlineAvailable
                  ? "Pickup or our own-rider delivery — pay online or on handover."
                  : "Pickup or our own-rider delivery — pay on handover."
                : onlineAvailable
                  ? "Pickup only for now — pay online or when you collect."
                  : "Pickup only for now — pay when you collect."}
            </p>
          </>
        )}
      </main>
    </div>
  );
}
