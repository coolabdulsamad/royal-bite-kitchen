import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowLeft,
  Banknote,
  Bike,
  Building2,
  Check,
  Copy,
  CreditCard,
  MapPin,
  Minus,
  Plus,
  Store,
  Timer,
  Trash2,
} from "lucide-react";
import { formatEtaRange } from "@contracts/orders";
import { DEFAULT_ZONE_ETA_MINUTES } from "@contracts/settings";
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
/** Bank-transfer hand-off: the track page shows where to send the money (v49). */
export const TRANSFER_PAY_KEY = "rbk_shop_transfer_pay";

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
  /** v49: handover (cash/POS on handover), online (Paystack), transfer (manual bank transfer). */
  const [payMethod, setPayMethod] = useState<"handover" | "online" | "transfer">("handover");
  const [copiedAccount, setCopiedAccount] = useState(false);
  // Pickup at the counter or our own rider brings it to you.
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  // null zone = "Other areas" priced at the catalog default fee.
  const [zoneId, setZoneId] = useState<number | null>(null);
  const [address, setAddress] = useState("");
  // v49: signed-in customers default of saving new delivery addresses — the
  // address book is the point of the account. Guests never see this.
  const [saveAddress, setSaveAddress] = useState(true);
  const [addressLabel, setAddressLabel] = useState("Home");
  const [addressNotes, setAddressNotes] = useState("");
  const [makeDefault, setMakeDefault] = useState(false);
  // Saved address chosen from the account list (null = typing a fresh one).
  const [savedAddressId, setSavedAddressId] = useState<number | null>(null);
  // Exact pin from the map — saved to the address book with the pin (v49).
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
    if (found) {
      setAddress(found.address);
      if (found.lat != null && found.lng != null) {
        setPin({ lat: found.lat, lng: found.lng, address: found.address });
      }
      // The area saved on the address drives the zone fee automatically.
      if (found.area) {
        const zone = zones.find((z) => z.name === found.area);
        if (zone) setZoneId(zone.id);
      }
    }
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
      // Bank-transfer confirmation screen: remember where to send the money.
      if (res.paymentMethod === "transfer" && res.transfer) {
        try {
          sessionStorage.setItem(
            TRANSFER_PAY_KEY,
            JSON.stringify({
              orderNo: res.orderNo,
              totalKobo: res.totalKobo,
              ...res.transfer,
            }),
          );
        } catch {
          /* sessionStorage unavailable — the track page still shows the order */
        }
        clearCart();
        navigate(`/order/track?no=${encodeURIComponent(res.orderNo)}&pay=transfer`);
        return;
      }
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
  const transferInfo = catalog.data?.payments.transfer ?? null;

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

  // ETA preview (v57) — kitchen prep plus the zone's travel time, shown as a
  // range so the customer knows roughly when to expect the food. The server
  // snapshots the same estimate on the order at placement time.
  const prepMinutes = catalog.data?.prepNoticeMinutes ?? 0;
  const etaPoint =
    prepMinutes +
    (fulfillment === "delivery"
      ? (chosenZone?.etaMinutes ?? DEFAULT_ZONE_ETA_MINUTES)
      : 0);

  // v49: when the address book loads and the customer hasn't touched anything,
  // preselect their default (or first) saved address and flip to delivery.
  const defaultPickedRef = useRef(false);
  useEffect(() => {
    if (defaultPickedRef.current) return;
    if (!customer || savedAddresses.length === 0 || savedAddressId !== null) return;
    if (address.trim().length > 0) return;
    defaultPickedRef.current = true;
    const def = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];
    setFulfillment("delivery");
    pickSavedAddress(def.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer, savedAddresses, savedAddressId, address]);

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
            addressLat: pin?.lat,
            addressLng: pin?.lng,
            addressNotes: addressNotes.trim() || undefined,
            addressIsDefault: makeDefault,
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
      placeOrder.mutate({
        ...payload,
        paymentMethod: payMethod === "transfer" && transferInfo ? "transfer" : "handover",
      });
    }
  }

  const payNow = payMethod === "online" && onlineAvailable;
  const payTransfer = payMethod === "transfer" && transferInfo !== null;

  return (
    <div className="min-h-screen" style={{ background: APP.cream, color: APP.ink }} data-testid="checkout-page">
      {/* Header */}
      <header className="sticky top-0 z-20" style={{ background: APP.night, color: APP.cream }}>
        <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-5 py-4 md:px-8">
          <Link to="/order/cart" aria-label="Back to cart" data-testid="checkout-back">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-2xl">Checkout</h1>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 pb-16 pt-5 md:px-8">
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
                {prepMinutes > 0 && (
                  <div className="flex items-center justify-between text-sm" data-testid="checkout-eta-row">
                    <span className="flex items-center gap-1.5" style={{ color: APP.inkSoft }}>
                      <Timer className="h-3.5 w-3.5" style={{ color: APP.purple }} />
                      {fulfillment === "delivery" ? "Estimated delivery" : "Ready in about"}
                    </span>
                    <span className="font-semibold">{formatEtaRange(etaPoint)}</span>
                  </div>
                )}
                <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 pt-1">
                  <span className="min-w-0 max-w-[55%] text-xs font-bold uppercase leading-4 tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                    {payNow
                      ? "Total · pay online"
                      : payTransfer
                        ? "Total · bank transfer"
                        : fulfillment === "delivery"
                          ? "Total · pay on delivery"
                          : "Total · pay at pickup"}
                  </span>
                  <span className="shrink-0 text-right font-display text-2xl" style={{ color: APP.night }} data-testid="checkout-total">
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

                    {/* Save-address toggle — signed-in customers (v49: label chips,
                        rider notes, default flag; pin goes along automatically) */}
                    {customer && savedAddressId === null && address.trim().length >= 10 && (
                      <div className="space-y-3" data-testid="save-address-row">
                        <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                          <input
                            type="checkbox"
                            checked={saveAddress}
                            onChange={(e) => setSaveAddress(e.target.checked)}
                            className="h-4 w-4 accent-[#9333EA]"
                            data-testid="checkout-save-address"
                          />
                          Save this address to my address book
                        </label>
                        {saveAddress && (
                          <div className="space-y-3 rounded-2xl bg-white p-4" style={{ border: `1px solid ${APP.cream}` }}>
                            <div className="flex flex-wrap gap-2" data-testid="checkout-address-label">
                              {["Home", "Work", "Other"].map((lbl) => (
                                <button
                                  key={lbl}
                                  type="button"
                                  onClick={() => setAddressLabel(lbl)}
                                  className="rounded-full px-4 py-1.5 text-xs font-bold"
                                  style={{
                                    background: addressLabel === lbl ? APP.purple : APP.cream,
                                    color: addressLabel === lbl ? "#fff" : APP.ink,
                                  }}
                                  data-testid={`label-${lbl.toLowerCase()}`}
                                >
                                  {lbl}
                                </button>
                              ))}
                            </div>
                            <input
                              value={addressNotes}
                              onChange={(e) => setAddressNotes(e.target.value)}
                              maxLength={255}
                              placeholder="Rider notes — gate code, landmark, call when you arrive…"
                              className="w-full rounded-lg px-3 py-2.5 text-sm outline-none placeholder:opacity-40"
                              style={{ background: APP.cream }}
                              data-testid="checkout-address-notes"
                            />
                            <label className="flex items-center gap-2 text-xs font-semibold" style={{ color: APP.inkSoft }}>
                              <input
                                type="checkbox"
                                checked={makeDefault}
                                onChange={(e) => setMakeDefault(e.target.checked)}
                                className="h-4 w-4 accent-[#9333EA]"
                                data-testid="checkout-address-default"
                              />
                              Make this my default address
                            </label>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Payment method — handover always; online/transfer when configured */}
            {(onlineAvailable || transferInfo) && (
              <section className="mt-6" data-testid="payment-method">
                <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
                  How do you want to pay?
                </p>
                <div className={`mt-3 grid gap-3 ${onlineAvailable && transferInfo ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`}>
                  <button
                    type="button"
                    onClick={() => setPayMethod("handover")}
                    className="rounded-2xl p-4 text-left transition-colors"
                    style={{
                      border: `2px solid ${payMethod === "handover" ? APP.purple : "transparent"}`,
                      background: "#fff",
                      boxShadow: "0 2px 10px rgba(36,16,51,0.06)",
                    }}
                    data-testid="pay-method-pickup"
                  >
                    <Banknote className="h-5 w-5" style={{ color: payMethod === "handover" ? APP.purple : APP.inkSoft }} />
                    <p className="mt-2 text-sm font-bold" style={{ color: APP.night }}>
                      {fulfillment === "delivery" ? "Pay on delivery" : "Pay at pickup"}
                    </p>
                    <p className="mt-1 text-[11px] leading-snug" style={{ color: APP.inkSoft }}>
                      {fulfillment === "delivery"
                        ? "Cash or POS when the rider arrives."
                        : "Cash or POS when you collect."}
                    </p>
                  </button>
                  {onlineAvailable && (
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
                  )}
                  {transferInfo && (
                    <button
                      type="button"
                      onClick={() => setPayMethod("transfer")}
                      className="rounded-2xl p-4 text-left transition-colors"
                      style={{
                        border: `2px solid ${payMethod === "transfer" ? APP.purple : "transparent"}`,
                        background: "#fff",
                        boxShadow: "0 2px 10px rgba(36,16,51,0.06)",
                      }}
                      data-testid="pay-method-transfer"
                    >
                      <Building2 className="h-5 w-5" style={{ color: payMethod === "transfer" ? APP.purple : APP.inkSoft }} />
                      <p className="mt-2 text-sm font-bold" style={{ color: APP.night }}>Bank transfer</p>
                      <p className="mt-1 text-[11px] leading-snug" style={{ color: APP.inkSoft }}>
                        Transfer to our account — we confirm and start cooking.
                      </p>
                    </button>
                  )}
                </div>

                {/* Transfer details — shown the moment transfer is picked */}
                {payTransfer && transferInfo && (
                  <div
                    className="mt-3 rounded-2xl p-4"
                    style={{ background: APP.nightSoft, color: APP.cream }}
                    data-testid="transfer-details"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: APP.gold }}>
                      Transfer {formatShopNaira(total)} to
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-lg font-bold tracking-wide" data-testid="transfer-account-number">
                          {transferInfo.accountNumber}
                        </p>
                        <p className="mt-0.5 text-xs opacity-80">
                          {transferInfo.bankName} · {transferInfo.accountName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(transferInfo.accountNumber);
                          setCopiedAccount(true);
                          setTimeout(() => setCopiedAccount(false), 2000);
                        }}
                        className="flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold"
                        style={{ background: APP.orange, color: "#fff" }}
                        data-testid="transfer-copy"
                      >
                        {copiedAccount ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedAccount ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <p className="mt-3 text-[11px] leading-relaxed opacity-75">
                      Place the order, then send the money. We'll confirm your transfer and
                      start cooking — use your phone number as the transfer narration.
                    </p>
                  </div>
                )}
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
                  : payTransfer
                    ? `Place order · transfer ${formatShopNaira(total)}`
                    : `Place order · ${formatShopNaira(total)}`}
            </button>
            <p className="mt-3 text-center text-[11px]" style={{ color: APP.inkSoft }}>
              {(() => {
                const ways = [
                  onlineAvailable ? "online" : null,
                  transferInfo ? "bank transfer" : null,
                  "on handover",
                ].filter(Boolean);
                const how = `Pay ${ways.join(", ")}.`;
                return deliveryAvailable
                  ? `Pickup or our own-rider delivery. ${how}`
                  : `Pickup only for now. ${how}`;
              })()}
            </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
