import { useEffect, useState, type FormEvent } from "react";
import { NavLink } from "react-router";
import {
  ArrowRight,
  Bike,
  CreditCard,
  Download,
  Globe,
  Instagram,
  KeyRound,
  MessageSquareText,
  Landmark,
  Loader2,
  MessageCircle,
  Plus,
  QrCode,
  ScrollText,
  ShieldCheck,
  Trash2,
  UserCog,
} from "lucide-react";
import QRCode from "qrcode";
import { trpc } from "@/providers/trpc";
import {
  DEFAULT_SETTINGS,
  type BusinessSettings,
} from "@contracts/settings";
import type { ExpenseApprovalPolicy } from "@contracts/money";
import { useAuth } from "@/lib/auth";
import { usePerms } from "@/lib/perms";
import { formatNaira } from "@contracts/money";

type SettingsData = BusinessSettings & { expenseApproval: ExpenseApprovalPolicy };

const inputCls =
  "mt-2 w-full border-b border-royal-line bg-transparent py-2.5 text-sm text-royal-cream placeholder:text-royal-dim/50 transition-colors focus:border-royal-accent focus:outline-none";
const labelCls =
  "text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim";
const sectionTitle =
  "text-[10px] font-semibold uppercase tracking-[0.3em] text-royal-accent";

/** Live mini-preview of how the receipt header/footer will look. */
function ReceiptPreview({
  name,
  address,
  phone,
  footer,
  showAddress,
}: {
  name: string;
  address: string;
  phone: string;
  footer: string;
  showAddress: boolean;
}) {
  return (
    <div
      data-testid="receipt-preview"
      className="bg-[#fdfbf7] px-4 py-5 font-mono text-[11px] leading-relaxed text-neutral-900"
    >
      <div className="text-center">
        <p className="text-[14px] font-bold tracking-wide">{name || "…"}</p>
        {showAddress && address && (
          <p className="mt-0.5 text-[10px] text-neutral-500">{address}</p>
        )}
        {phone && <p className="text-[10px] text-neutral-500">{phone}</p>}
        <p className="mt-1 text-[10px] text-neutral-500">
          26 Nov 2026, 10:30 AM
        </p>
        <p className="mt-1 text-[11px] font-semibold">Receipt RB-000001</p>
        <p className="text-[10px] text-neutral-500">Served by Cashier</p>
      </div>
      <div className="my-2 border-t border-dashed border-neutral-400" />
      <div className="flex justify-between">
        <span>1× Jollof Rice</span>
        <span className="font-semibold">₦2,500</span>
      </div>
      <div className="my-2 border-t border-dashed border-neutral-400" />
      <div className="flex justify-between text-[12px] font-bold">
        <span>TOTAL</span>
        <span>₦2,500</span>
      </div>
      <div className="my-2 border-t border-dashed border-neutral-400" />
      <p className="text-center text-[10px] text-neutral-500">{footer || "…"}</p>
    </div>
  );
}

const SHORTCUTS = [
  {
    testid: "shortcut-staff",
    to: "/staff",
    icon: UserCog,
    title: "Staff & roles",
    body: "Add staff, set roles and reset PINs.",
  },
  {
    testid: "shortcut-terminals",
    to: "/money",
    icon: Landmark,
    title: "Bank POS terminals",
    body: "Register and manage card terminals on the Money page.",
  },
  {
    testid: "shortcut-activity",
    to: "/activity",
    icon: ScrollText,
    title: "Activity log",
    body: "See every sensitive action — who did what, and when.",
  },
];

/** Superadmin-only: the expense approval workflow rules. */
function ExpenseApprovalSection({ initial }: { initial: ExpenseApprovalPolicy }) {
  const utils = trpc.useUtils();
  const [required, setRequired] = useState(initial.required);
  const [threshold, setThreshold] = useState(
    initial.thresholdKobo > 0 ? String(initial.thresholdKobo / 100) : "",
  );
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const save = trpc.settings.updateExpenseApproval.useMutation({
    onSuccess: (policy) => {
      utils.settings.get.setData(undefined, (prev) =>
        prev ? { ...prev, expenseApproval: policy } : prev,
      );
      void utils.money.expenses.list.invalidate();
      void utils.money.expenses.pendingQueue.invalidate();
      setNotice({ kind: "ok", text: "Approval rules saved — they apply to new expenses immediately." });
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    save.mutate({ required, thresholdNaira: Number(threshold) || 0 });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-12 border border-royal-line p-6"
      data-testid="expense-approval-section"
    >
      <p className={`${sectionTitle} flex items-center gap-2`}>
        <ShieldCheck className="h-3.5 w-3.5" /> Expense approvals · super admin only
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-royal-dim">
        When approval is on, expenses recorded by staff without the approval
        grant start as <span className="text-amber-300">pending</span> — they do
        not touch the cash drawer or reports until an approver signs them off on
        the Money page. You choose who may approve on the{" "}
        <NavLink to="/permissions" className="text-royal-accent underline underline-offset-2">
          Permissions page
        </NavLink>{" "}
        (Expense approvals row). Your own and admin expenses approve instantly.
      </p>
      <label className="mt-6 flex cursor-pointer items-center gap-3">
        <input
          data-testid="approval-required"
          type="checkbox"
          className="h-4 w-4 accent-[#9333EA]"
          checked={required}
          onChange={(e) => setRequired(e.target.checked)}
        />
        <span className="text-sm text-royal-cream">
          Require approval before an expense counts
        </span>
      </label>
      <label className="mt-6 block max-w-xs">
        <span className={labelCls}>Auto-approve below (₦)</span>
        <input
          data-testid="approval-threshold"
          className={inputCls}
          value={threshold}
          onChange={(e) => setThreshold(e.target.value.replace(/[^0-9.]/g, ""))}
          placeholder="0"
          inputMode="decimal"
        />
        <span className="mt-1 block text-xs text-royal-dim/70">
          0 or empty = every expense needs sign-off.
        </span>
      </label>
      {notice && (
        <p
          data-testid="approval-notice"
          className={`mt-5 text-sm ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
        >
          {notice.text}
        </p>
      )}
      <button
        data-testid="approval-save"
        type="submit"
        disabled={save.isPending}
        className="mt-5 flex items-center gap-2 bg-royal-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-accent disabled:opacity-50"
      >
        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
        Save approval rules
      </button>
    </form>
  );
}

/** Online ordering (web shop / WhatsApp) — ordering domain: view reads, manage edits. */
function OrderingSection() {
  const perms = usePerms();
  const canManage = perms.has("ordering", "manage");
  const utils = trpc.useUtils();
  const query = trpc.ordering.settings.useQuery();
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [pickup, setPickup] = useState<boolean | null>(null);
  const [delivery, setDelivery] = useState<boolean | null>(null);
  const [whatsapp, setWhatsapp] = useState<boolean | null>(null);
  const [instagram, setInstagram] = useState<boolean | null>(null);
  const [hours, setHours] = useState<string | null>(null);
  const [minOrder, setMinOrder] = useState<string | null>(null);
  const [deliveryFee, setDeliveryFee] = useState<string | null>(null);
  const [prepNotice, setPrepNotice] = useState<string | null>(null);
  const [riderPay, setRiderPay] = useState<string | null>(null);

  const data = query.data;
  const save = trpc.ordering.update.useMutation({
    onSuccess: (updated) => {
      utils.ordering.settings.setData(undefined, updated);
      setNotice({ kind: "ok", text: "Ordering settings saved — the web shop picks them up immediately." });
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  if (!data) {
    return (
      <div className="mt-12 border border-royal-line p-6" data-testid="ordering-section">
        <p className={`${sectionTitle} flex items-center gap-2`}>
          <Globe className="h-3.5 w-3.5" /> Online ordering · web, WhatsApp &amp; Instagram
        </p>
        <p className="mt-4 flex items-center gap-2 text-sm text-royal-dim">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      </div>
    );
  }

  const vEnabled = enabled ?? data.enabled;
  const vPickup = pickup ?? data.pickupEnabled;
  const vDelivery = delivery ?? data.deliveryEnabled;
  const vWhatsapp = whatsapp ?? data.whatsappEnabled;
  const vInstagram = instagram ?? data.instagramEnabled;
  const vHours = hours ?? data.hours;
  const vMinOrder = minOrder ?? (data.minOrderKobo > 0 ? String(data.minOrderKobo / 100) : "");
  const vDeliveryFee = deliveryFee ?? (data.deliveryFeeKobo > 0 ? String(data.deliveryFeeKobo / 100) : "");
  const vPrepNotice = prepNotice ?? String(data.prepNoticeMinutes);
  const vRiderPay = riderPay ?? String(data.riderCommissionKobo / 100);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    save.mutate({
      enabled: vEnabled,
      pickupEnabled: vPickup,
      deliveryEnabled: vDelivery,
      whatsappEnabled: vWhatsapp,
      instagramEnabled: vInstagram,
      hours: vHours,
      minOrderNaira: Number(vMinOrder) || 0,
      deliveryFeeNaira: Number(vDeliveryFee) || 0,
      prepNoticeMinutes: Math.round(Number(vPrepNotice) || 0),
      riderCommissionNaira: Number(vRiderPay) || 0,
    });
  }

  const toggles: { label: string; hint: string; value: boolean; set: (v: boolean) => void; testid: string }[] = [
    { label: "Web ordering", hint: "Customers can browse the menu and order on the public web page", value: vEnabled, set: setEnabled, testid: "ordering-enabled" },
    { label: "Pickup orders", hint: "Customers collect at the counter", value: vPickup, set: setPickup, testid: "ordering-pickup" },
    { label: "Delivery orders", hint: "Customers enter an address and pay the delivery fee", value: vDelivery, set: setDelivery, testid: "ordering-delivery" },
    { label: "WhatsApp ordering", hint: "Customers order by chatting with the WhatsApp business number", value: vWhatsapp, set: setWhatsapp, testid: "ordering-whatsapp" },
    { label: "Instagram ordering", hint: "Customers order by sending DMs to the restaurant's Instagram account", value: vInstagram, set: setInstagram, testid: "ordering-instagram" },
  ];

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-12 border border-royal-line p-6"
      data-testid="ordering-section"
    >
      <p className={`${sectionTitle} flex items-center gap-2`}>
        <Globe className="h-3.5 w-3.5" /> Online ordering · web, WhatsApp &amp; Instagram
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-royal-dim">
        These switches control the customer-facing ordering channels. Turning{" "}
        <span className="text-royal-cream">Web ordering</span> on publishes the
        live menu on the public ordering page; the other channels can be
        toggled independently.{" "}
        {!canManage && (
          <span className="text-amber-300">You have view-only access — an admin can change these.</span>
        )}
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {toggles.map((t) => (
          <label key={t.testid} className="flex cursor-pointer items-start gap-3 border border-royal-line/60 p-4">
            <input
              data-testid={t.testid}
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-[#9333EA]"
              checked={t.value}
              disabled={!canManage}
              onChange={(e) => t.set(e.target.checked)}
            />
            <span>
              <span className="block text-sm font-semibold text-royal-cream">{t.label}</span>
              <span className="mt-0.5 block text-xs text-royal-dim">{t.hint}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className={labelCls}>Ordering hours</span>
          <input
            data-testid="ordering-hours"
            className={inputCls}
            value={vHours}
            disabled={!canManage}
            onChange={(e) => setHours(e.target.value)}
            placeholder="e.g. 09:00 – 21:00 (empty = always open)"
          />
        </label>
        <label className="block">
          <span className={labelCls}>Preparation notice (minutes)</span>
          <input
            data-testid="ordering-prep-notice"
            className={inputCls}
            value={vPrepNotice}
            disabled={!canManage}
            onChange={(e) => setPrepNotice(e.target.value.replace(/[^0-9]/g, ""))}
            inputMode="numeric"
          />
        </label>
        <label className="block">
          <span className={labelCls}>Minimum order (₦)</span>
          <input
            data-testid="ordering-min-order"
            className={inputCls}
            value={vMinOrder}
            disabled={!canManage}
            onChange={(e) => setMinOrder(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="0"
            inputMode="decimal"
          />
          <span className="mt-1 block text-xs text-royal-dim/70">0 or empty = no minimum.</span>
        </label>
        <label className="block">
          <span className={labelCls}>Delivery fee (₦)</span>
          <input
            data-testid="ordering-delivery-fee"
            className={inputCls}
            value={vDeliveryFee}
            disabled={!canManage}
            onChange={(e) => setDeliveryFee(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="0"
            inputMode="decimal"
          />
          <span className="mt-1 block text-xs text-royal-dim/70">
            Current: {formatNaira((Number(vDeliveryFee) || 0) * 100)}
          </span>
        </label>
        <label className="block">
          <span className={labelCls}>Rider pay per delivery (₦)</span>
          <input
            data-testid="ordering-rider-pay"
            className={inputCls}
            value={vRiderPay}
            disabled={!canManage}
            onChange={(e) => setRiderPay(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="500"
            inputMode="decimal"
          />
          <span className="mt-1 block text-xs text-royal-dim/70">
            Earned for each completed delivery — tracked on the Riders page.
          </span>
        </label>
      </div>
      {notice && (
        <p
          data-testid="ordering-notice"
          className={`mt-5 text-sm ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
        >
          {notice.text}
        </p>
      )}
      {canManage && (
        <button
          data-testid="ordering-save"
          type="submit"
          disabled={save.isPending}
          className="mt-5 flex items-center gap-2 bg-royal-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-accent disabled:opacity-50"
        >
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          Save ordering settings
        </button>
      )}
    </form>
  );
}

/**
 * Delivery zones (Phase 6) — named areas with their own rider fee. Zones
 * are saved separately from the main ordering toggles because the list is
 * add/remove rather than fixed fields. The server assigns ids and dedupes
 * names; fees are sent in naira and stored in kobo.
 */
function DeliveryZonesSection() {
  const perms = usePerms();
  const canManage = perms.has("ordering", "manage");
  const utils = trpc.useUtils();
  const query = trpc.ordering.settings.useQuery();
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  type ZoneRow = { id?: number; name: string; feeNaira: string; etaMinutes: string; active: boolean };
  const [rows, setRows] = useState<ZoneRow[] | null>(null);

  const data = query.data;
  const save = trpc.ordering.updateZones.useMutation({
    onSuccess: (updated) => {
      utils.ordering.settings.setData(undefined, updated);
      setNotice({ kind: "ok", text: "Delivery zones saved — checkout and the WhatsApp bot use the new fees immediately." });
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  if (!data) return null;

  const vRows: ZoneRow[] =
    rows ??
    data.zones.map((z) => ({
      id: z.id,
      name: z.name,
      feeNaira: z.feeKobo > 0 ? String(z.feeKobo / 100) : "",
      etaMinutes: String(z.etaMinutes),
      active: z.active,
    }));

  function patchRow(index: number, patch: Partial<ZoneRow>) {
    setRows(vRows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    save.mutate({
      zones: vRows
        .filter((r) => r.name.trim().length >= 2)
        .map((r) => ({
          id: r.id,
          name: r.name.trim(),
          feeNaira: Number(r.feeNaira) || 0,
          etaMinutes: Math.max(5, Math.round(Number(r.etaMinutes) || 25)),
          active: r.active,
        })),
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-12 border border-royal-line p-6"
      data-testid="delivery-zones-section"
    >
      <p className={`${sectionTitle} flex items-center gap-2`}>
        <Bike className="h-3.5 w-3.5" /> Delivery zones &amp; rider fees
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-royal-dim">
        Named areas your own riders cover, each with its delivery fee. Customers
        pick a zone at checkout; anywhere outside the zones uses the default
        delivery fee above. Disabled zones stay on old orders but disappear
        from checkout.{" "}
        {!canManage && (
          <span className="text-amber-300">You have view-only access — an admin can change these.</span>
        )}
      </p>

      <div className="mt-6 space-y-3">
        {vRows.map((zone, i) => (
          <div
            key={zone.id ?? `new-${i}`}
            className="grid grid-cols-[1fr_auto] items-end gap-3 border border-royal-line/60 p-4 sm:grid-cols-[1fr_120px_110px_auto_auto] sm:gap-4"
          >
            <label className="block min-w-0">
              <span className={labelCls}>Zone name</span>
              <input
                data-testid={`zone-name-${i}`}
                className={inputCls}
                value={zone.name}
                disabled={!canManage}
                onChange={(e) => patchRow(i, { name: e.target.value })}
                placeholder="e.g. Kuchiika"
              />
            </label>
            <label className="block">
              <span className={labelCls}>Fee (₦)</span>
              <input
                data-testid={`zone-fee-${i}`}
                className={inputCls}
                value={zone.feeNaira}
                disabled={!canManage}
                onChange={(e) =>
                  patchRow(i, { feeNaira: e.target.value.replace(/[^0-9.]/g, "") })
                }
                placeholder="0"
                inputMode="decimal"
              />
            </label>
            <label className="block">
              <span className={labelCls}>ETA (min)</span>
              <input
                data-testid={`zone-eta-${i}`}
                className={inputCls}
                value={zone.etaMinutes}
                disabled={!canManage}
                onChange={(e) =>
                  patchRow(i, { etaMinutes: e.target.value.replace(/[^0-9]/g, "") })
                }
                placeholder="25"
                inputMode="numeric"
              />
            </label>
            <label className="flex items-center gap-2 pb-2 text-xs text-royal-dim">
              <input
                data-testid={`zone-active-${i}`}
                type="checkbox"
                className="h-4 w-4 accent-[#9333EA]"
                checked={zone.active}
                disabled={!canManage}
                onChange={(e) => patchRow(i, { active: e.target.checked })}
              />
              Active
            </label>
            {canManage && (
              <button
                type="button"
                data-testid={`zone-remove-${i}`}
                onClick={() => setRows(vRows.filter((_, j) => j !== i))}
                title="Remove zone"
                className="flex h-9 w-9 items-center justify-center border border-royal-line text-royal-dim transition-colors hover:border-rose-400 hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
              </button>
            )}
          </div>
        ))}
        {vRows.length === 0 && (
          <p className="border border-dashed border-royal-line/60 p-4 text-sm text-royal-dim">
            No zones yet — every delivery uses the default fee above.
          </p>
        )}
      </div>

      {canManage && vRows.length < 20 && (
        <button
          type="button"
          data-testid="zone-add"
          onClick={() => setRows([...vRows, { name: "", feeNaira: "", etaMinutes: "25", active: true }])}
          className="mt-4 flex items-center gap-2 border border-royal-line px-4 py-2 text-xs font-semibold uppercase tracking-[0.15em] text-royal-dim transition-colors hover:border-royal-accent hover:text-royal-accent"
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
          Add zone
        </button>
      )}

      {notice && (
        <p
          data-testid="zones-notice"
          className={`mt-5 text-sm ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
        >
          {notice.text}
        </p>
      )}
      {canManage && (
        <button
          data-testid="zones-save"
          type="submit"
          disabled={save.isPending}
          className="mt-5 flex items-center gap-2 bg-royal-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-accent disabled:opacity-50"
        >
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          Save delivery zones
        </button>
      )}
    </form>
  );
}

/**
 * Online payments (v43) — SUPERADMIN ONLY. The Paystack secret key is
 * write-only: the form shows it masked and only sends a new value when the
 * field is actually filled in. Until a live sk_ key is stored the shop runs
 * in test mode with a built-in simulator, so the flow can be rehearsed
 * end-to-end before a single real naira moves.
 */
function PaymentsSection() {
  const utils = trpc.useUtils();
  const query = trpc.ordering.paymentSettings.useQuery();
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [secretKey, setSecretKey] = useState("");

  const data = query.data;
  const save = trpc.ordering.updatePayments.useMutation({
    onSuccess: (updated) => {
      utils.ordering.paymentSettings.setData(undefined, updated);
      setSecretKey("");
      setNotice({
        kind: "ok",
        text: updated.live
          ? "Payment settings saved — live Paystack keys are active."
          : "Payment settings saved — test mode (no live key stored).",
      });
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  if (!data) {
    return (
      <div className="mt-12 border border-royal-line p-6" data-testid="payments-section">
        <p className={`${sectionTitle} flex items-center gap-2`}>
          <CreditCard className="h-3.5 w-3.5" /> Online payments · Paystack
        </p>
        <p className="mt-4 flex items-center gap-2 text-sm text-royal-dim">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      </div>
    );
  }

  const vEnabled = enabled ?? data.enabled;
  const vPublicKey = publicKey ?? data.publicKey;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    save.mutate({
      enabled: vEnabled,
      publicKey: vPublicKey,
      secretKey: secretKey.trim() || undefined,
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-12 border border-royal-line p-6"
      data-testid="payments-section"
    >
      <p className={`${sectionTitle} flex items-center gap-2`}>
        <CreditCard className="h-3.5 w-3.5" /> Online payments · Paystack
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-royal-dim">
        Let customers pay online (card, bank transfer, USSD) when they order
        on the web shop. Paid orders arrive in the kitchen already marked{" "}
        <span className="text-royal-cream">Paid</span> and land in the Bank
        ledger automatically.{" "}
        {data.live ? (
          <span className="text-emerald-400">Live keys active.</span>
        ) : (
          <span className="text-amber-300">
            Test mode — no live secret key stored, so the shop uses a built-in
            payment simulator.
          </span>
        )}
      </p>

      <div className="mt-6">
        <label className="flex cursor-pointer items-start gap-3 border border-royal-line/60 p-4">
          <input
            data-testid="paystack-enabled"
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-[#9333EA]"
            checked={vEnabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-semibold text-royal-cream">Online card payments</span>
            <span className="mt-0.5 block text-xs text-royal-dim">
              Show "Pay now" at checkout on the web shop
            </span>
          </span>
        </label>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className={labelCls}>Paystack public key</span>
          <input
            data-testid="paystack-public-key"
            className={inputCls}
            value={vPublicKey}
            onChange={(e) => setPublicKey(e.target.value)}
            placeholder="pk_live_… / pk_test_…"
            autoComplete="off"
          />
        </label>
        <label className="block">
          <span className={labelCls}>Paystack secret key</span>
          <input
            data-testid="paystack-secret-key"
            className={inputCls}
            value={secretKey}
            onChange={(e) => setSecretKey(e.target.value)}
            placeholder={data.hasSecret ? data.secretKeyMasked : "sk_live_… / sk_test_…"}
            autoComplete="off"
            type="password"
          />
          <span className="mt-1 block text-xs text-royal-dim/70">
            {data.hasSecret
              ? `Stored: ${data.secretKeyMasked} — fill in only to replace it.`
              : "Never shown after saving. Test keys keep the shop in test mode."}
          </span>
        </label>
      </div>

      {notice && (
        <p
          data-testid="payments-notice"
          className={`mt-5 text-sm ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
        >
          {notice.text}
        </p>
      )}
      <button
        data-testid="payments-save"
        type="submit"
        disabled={save.isPending}
        className="mt-5 flex items-center gap-2 bg-royal-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-accent disabled:opacity-50"
      >
        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
        Save payment settings
      </button>
    </form>
  );
}

/**
 * WhatsApp bot (Phase 5): Meta Cloud API credentials + welcome text
 * (superadmin only), then the conversation log + open "talk to staff" flags
 * for everyone with ordering:view. In dev mode (no live credentials) the log
 * IS the outbox — every bot reply is recorded there instead of going to Meta.
 */
function WhatsappSection() {
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const perms = usePerms();
  const settingsQ = trpc.ordering.whatsappSettings.useQuery(undefined, {
    enabled: user?.role === "superadmin",
  });
  const logQ = trpc.ordering.whatsappLog.useQuery({ limit: 60 });
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [phoneNumberId, setPhoneNumberId] = useState<string | null>(null);
  const [businessNumber, setBusinessNumber] = useState<string | null>(null);
  const [verifyToken, setVerifyToken] = useState<string | null>(null);
  const [welcomeText, setWelcomeText] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState("");
  const [appSecret, setAppSecret] = useState("");

  const save = trpc.ordering.updateWhatsapp.useMutation({
    onSuccess: (updated) => {
      utils.ordering.whatsappSettings.setData(undefined, updated);
      setAccessToken("");
      setAppSecret("");
      setNotice({
        kind: "ok",
        text: updated.live
          ? "WhatsApp settings saved — live Meta credentials are active."
          : "WhatsApp settings saved — dev mode (replies are recorded in the log below).",
      });
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  const resolve = trpc.ordering.resolveWhatsappHelp.useMutation({
    onSuccess: () => {
      void utils.ordering.whatsappLog.invalidate();
    },
  });

  const wa = settingsQ.data;
  const canManage = perms.has("ordering", "manage");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!wa) return;
    setNotice(null);
    save.mutate({
      phoneNumberId: phoneNumberId ?? wa.phoneNumberId,
      businessNumber: businessNumber ?? wa.businessNumber,
      verifyToken: verifyToken ?? wa.verifyToken,
      welcomeText: welcomeText ?? wa.welcomeText,
      accessToken: accessToken.trim() || undefined,
      appSecret: appSecret.trim() || undefined,
    });
  }

  return (
    <div className="mt-12 border border-royal-line p-6" data-testid="whatsapp-section">
      <p className={`${sectionTitle} flex items-center gap-2`}>
        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp ordering bot
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-royal-dim">
        Customers order by chatting with the restaurant's WhatsApp number —
        menu, cart and checkout all happen inside the chat, and the kitchen
        board shows a <span className="text-emerald-400">WHATSAPP</span> badge.
        Turn the channel on under Online ordering above.{" "}
        {user?.role === "superadmin" && wa ? (
          wa.live ? (
            <span className="text-emerald-400">Live Meta credentials active.</span>
          ) : (
            <span className="text-amber-300">
              Dev mode — no live credentials stored, so bot replies are
              recorded in the log below instead of being sent to Meta.
            </span>
          )
        ) : null}
      </p>

      {user?.role === "superadmin" && (
        wa ? (
          <form onSubmit={handleSubmit} className="mt-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className={labelCls}>Business number (display)</span>
                <input
                  data-testid="wa-business-number"
                  className={inputCls}
                  value={businessNumber ?? wa.businessNumber}
                  onChange={(e) => setBusinessNumber(e.target.value)}
                  placeholder="+234 913 730 7649"
                  autoComplete="off"
                />
              </label>
              <label className="block">
                <span className={labelCls}>Meta phone number ID</span>
                <input
                  data-testid="wa-phone-number-id"
                  className={inputCls}
                  value={phoneNumberId ?? wa.phoneNumberId}
                  onChange={(e) => setPhoneNumberId(e.target.value)}
                  placeholder="e.g. 123456789012345"
                  autoComplete="off"
                />
              </label>
              <label className="block">
                <span className={labelCls}>Webhook verify token</span>
                <input
                  data-testid="wa-verify-token"
                  className={inputCls}
                  value={verifyToken ?? wa.verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="Any secret phrase — paste the same one into Meta"
                  autoComplete="off"
                />
              </label>
              <label className="block">
                <span className={labelCls}>Meta access token</span>
                <input
                  data-testid="wa-access-token"
                  className={inputCls}
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder={wa.hasAccessToken ? wa.accessTokenMasked : "EAAG…"}
                  autoComplete="off"
                />
                <span className="mt-1 block text-xs text-royal-dim/70">
                  {wa.hasAccessToken
                    ? `Stored: ${wa.accessTokenMasked} — fill in only to replace it.`
                    : "Never shown after saving."}
                </span>
              </label>
              <label className="block">
                <span className={labelCls}>Meta app secret (webhook signature)</span>
                <input
                  data-testid="wa-app-secret"
                  className={inputCls}
                  type="password"
                  value={appSecret}
                  onChange={(e) => setAppSecret(e.target.value)}
                  placeholder={wa.hasAppSecret ? wa.appSecretMasked : "From Meta app settings"}
                  autoComplete="off"
                />
                <span className="mt-1 block text-xs text-royal-dim/70">
                  {wa.hasAppSecret
                    ? `Stored: ${wa.appSecretMasked} — fill in only to replace it.`
                    : "Once set, unsigned webhook calls are rejected."}
                </span>
              </label>
              <label className="block sm:col-span-2">
                <span className={labelCls}>Welcome message</span>
                <textarea
                  data-testid="wa-welcome-text"
                  className={`${inputCls} min-h-20 resize-y`}
                  value={welcomeText ?? wa.welcomeText}
                  onChange={(e) => setWelcomeText(e.target.value)}
                  maxLength={500}
                />
              </label>
            </div>
            {notice && (
              <p
                data-testid="wa-notice"
                className={`mt-5 text-sm ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
              >
                {notice.text}
              </p>
            )}
            <button
              data-testid="wa-save"
              type="submit"
              disabled={save.isPending}
              className="mt-5 flex items-center gap-2 bg-royal-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-accent disabled:opacity-50"
            >
              {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save WhatsApp settings
            </button>
          </form>
        ) : (
          <p className="mt-4 flex items-center gap-2 text-sm text-royal-dim">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        )
      )}

      {/* Scan-to-order QR — print for tables and the counter */}
      {(wa?.businessNumber ?? "").replace(/\D/g, "").length >= 7 && (
        <WhatsappQrCard
          businessNumber={(wa?.businessNumber ?? "").replace(/\D/g, "")}
          canManage={canManage}
        />
      )}

      {/* talk-to-staff flags */}
      {(logQ.data?.helpRequests.length ?? 0) > 0 && (
        <div className="mt-8" data-testid="wa-help-list">
          <p className={sectionTitle}>Customers asking for a person</p>
          <div className="mt-3 divide-y divide-royal-line/50 border border-royal-line/60">
            {logQ.data!.helpRequests.map((h) => (
              <div
                key={h.sessionId}
                data-testid={`wa-help-${h.sessionId}`}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-royal-cream">+{h.phone}</p>
                  <p className="text-xs text-royal-dim">
                    {new Date(h.updatedAt).toLocaleString("en-NG")}
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    data-testid={`wa-help-resolve-${h.sessionId}`}
                    onClick={() => resolve.mutate({ sessionId: h.sessionId })}
                    disabled={resolve.isPending}
                    className="border border-royal-line px-4 py-2 text-xs font-semibold text-royal-cream transition-colors hover:border-royal-accent disabled:opacity-50"
                  >
                    Mark handled
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* conversation log */}
      <div className="mt-8 flex items-center justify-between">
        <p className={sectionTitle}>Conversation log</p>
        <button
          type="button"
          data-testid="wa-refresh"
          onClick={() => void logQ.refetch()}
          className="text-xs font-semibold text-royal-dim transition-colors hover:text-royal-accent"
        >
          Refresh
        </button>
      </div>
      <div className="mt-3 max-h-96 overflow-y-auto border border-royal-line/60" data-testid="wa-log">
        {!logQ.data ? (
          <p className="px-4 py-6 text-sm text-royal-dim">Loading…</p>
        ) : logQ.data.messages.length === 0 ? (
          <p className="px-4 py-6 text-sm text-royal-dim">
            No WhatsApp messages yet — they'll appear here as customers chat with the bot.
          </p>
        ) : (
          <div className="divide-y divide-royal-line/40">
            {logQ.data.messages.map((m) => (
              <div key={m.id} data-testid={`wa-msg-${m.id}`} className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-royal-dim">
                    {m.direction === "in" ? "📩 Customer" : "📤 Bot"} · +{m.phone}
                    {m.kind !== "text" ? ` · ${m.kind}` : ""}
                  </p>
                  <p className="text-[10px] text-royal-dim/70">
                    {new Date(m.createdAt).toLocaleString("en-NG")}
                  </p>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-royal-cream/90">
                  {m.body.length > 300 ? `${m.body.slice(0, 300)}…` : m.body}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Instagram ordering bot (v54): Meta Messaging credentials + welcome text
 * (superadmin only), then the conversation log + open "talk to staff" flags
 * for everyone with ordering:view. In dev mode (no live credentials) the log
 * IS the outbox — every bot reply is recorded there instead of going to Meta.
 */
function InstagramSection() {
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const perms = usePerms();
  const settingsQ = trpc.ordering.instagramSettings.useQuery(undefined, {
    enabled: user?.role === "superadmin",
  });
  const logQ = trpc.ordering.instagramLog.useQuery({ limit: 60 });
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [pageId, setPageId] = useState<string | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [verifyToken, setVerifyToken] = useState<string | null>(null);
  const [welcomeText, setWelcomeText] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState("");
  const [appSecret, setAppSecret] = useState("");

  const save = trpc.ordering.updateInstagram.useMutation({
    onSuccess: (updated) => {
      utils.ordering.instagramSettings.setData(undefined, updated);
      setAccessToken("");
      setAppSecret("");
      setNotice({
        kind: "ok",
        text: updated.live
          ? "Instagram settings saved — live Meta credentials are active."
          : "Instagram settings saved — dev mode (replies are recorded in the log below).",
      });
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  const resolve = trpc.ordering.resolveInstagramHelp.useMutation({
    onSuccess: () => {
      void utils.ordering.instagramLog.invalidate();
    },
  });

  const ig = settingsQ.data;
  const canManage = perms.has("ordering", "manage");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!ig) return;
    setNotice(null);
    save.mutate({
      pageId: pageId ?? ig.pageId,
      username: username ?? ig.username,
      verifyToken: verifyToken ?? ig.verifyToken,
      welcomeText: welcomeText ?? ig.welcomeText,
      accessToken: accessToken.trim() || undefined,
      appSecret: appSecret.trim() || undefined,
    });
  }

  return (
    <div className="mt-12 border border-royal-line p-6" data-testid="instagram-section">
      <p className={`${sectionTitle} flex items-center gap-2`}>
        <Instagram className="h-3.5 w-3.5" /> Instagram ordering bot
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-royal-dim">
        Customers order by sending DMs to the restaurant's Instagram account —
        menu, cart and checkout all happen inside the chat, and the kitchen
        board shows a <span className="text-pink-400">INSTAGRAM</span> badge.
        Turn the channel on under Online ordering above.{" "}
        {user?.role === "superadmin" && ig ? (
          ig.live ? (
            <span className="text-emerald-400">Live Meta credentials active.</span>
          ) : (
            <span className="text-amber-300">
              Dev mode — no live credentials stored, so bot replies are
              recorded in the log below instead of being sent to Meta.
            </span>
          )
        ) : null}
      </p>

      {user?.role === "superadmin" && (
        ig ? (
          <form onSubmit={handleSubmit} className="mt-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className={labelCls}>Instagram username (display)</span>
                <input
                  data-testid="ig-username"
                  className={inputCls}
                  value={username ?? ig.username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="@royalbitekitchen"
                  autoComplete="off"
                />
              </label>
              <label className="block">
                <span className={labelCls}>Instagram page / account ID</span>
                <input
                  data-testid="ig-page-id"
                  className={inputCls}
                  value={pageId ?? ig.pageId}
                  onChange={(e) => setPageId(e.target.value)}
                  placeholder="e.g. 17841400000000000"
                  autoComplete="off"
                />
              </label>
              <label className="block">
                <span className={labelCls}>Webhook verify token</span>
                <input
                  data-testid="ig-verify-token"
                  className={inputCls}
                  value={verifyToken ?? ig.verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="Any secret phrase — paste the same one into Meta"
                  autoComplete="off"
                />
              </label>
              <label className="block">
                <span className={labelCls}>Meta access token</span>
                <input
                  data-testid="ig-access-token"
                  className={inputCls}
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder={ig.hasAccessToken ? ig.accessTokenMasked : "EAAG…"}
                  autoComplete="off"
                />
                <span className="mt-1 block text-xs text-royal-dim/70">
                  {ig.hasAccessToken
                    ? `Stored: ${ig.accessTokenMasked} — fill in only to replace it.`
                    : "Never shown after saving."}
                </span>
              </label>
              <label className="block sm:col-span-2">
                <span className={labelCls}>Meta app secret (webhook signature)</span>
                <input
                  data-testid="ig-app-secret"
                  className={inputCls}
                  type="password"
                  value={appSecret}
                  onChange={(e) => setAppSecret(e.target.value)}
                  placeholder={ig.hasAppSecret ? ig.appSecretMasked : "From Meta app settings"}
                  autoComplete="off"
                />
                <span className="mt-1 block text-xs text-royal-dim/70">
                  {ig.hasAppSecret
                    ? `Stored: ${ig.appSecretMasked} — fill in only to replace it.`
                    : "Once set, unsigned webhook calls are rejected."}
                </span>
              </label>
              <label className="block sm:col-span-2">
                <span className={labelCls}>Welcome message</span>
                <textarea
                  data-testid="ig-welcome-text"
                  className={`${inputCls} min-h-20 resize-y`}
                  value={welcomeText ?? ig.welcomeText}
                  onChange={(e) => setWelcomeText(e.target.value)}
                  maxLength={500}
                />
              </label>
            </div>
            <div
              className="mt-5 border border-royal-line/60 bg-royal-surface/40 px-4 py-3"
              data-testid="ig-webhook-hint"
            >
              <p className={labelCls}>Webhook URL for the Meta app</p>
              <p className="mt-1.5 break-all font-mono text-xs text-royal-cream/90">
                {`${window.location.origin}/api/webhooks/instagram`}
              </p>
              <p className="mt-1 text-xs text-royal-dim/80">
                Paste this into Meta → Webhooks → Instagram, with the verify token above.
              </p>
            </div>
            {notice && (
              <p
                data-testid="ig-notice"
                className={`mt-5 text-sm ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
              >
                {notice.text}
              </p>
            )}
            <button
              data-testid="ig-save"
              type="submit"
              disabled={save.isPending}
              className="mt-5 flex items-center gap-2 bg-royal-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-accent disabled:opacity-50"
            >
              {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Instagram settings
            </button>
          </form>
        ) : (
          <p className="mt-4 flex items-center gap-2 text-sm text-royal-dim">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        )
      )}

      {/* talk-to-staff flags */}
      {(logQ.data?.helpRequests.length ?? 0) > 0 && (
        <div className="mt-8" data-testid="ig-help-list">
          <p className={sectionTitle}>Customers asking for a person</p>
          <div className="mt-3 divide-y divide-royal-line/50 border border-royal-line/60">
            {logQ.data!.helpRequests.map((h) => (
              <div
                key={h.sessionId}
                data-testid={`ig-help-${h.sessionId}`}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-royal-cream">
                    IG ···{h.igSid.slice(-6)}{h.phone ? ` · +${h.phone}` : ""}
                  </p>
                  <p className="text-xs text-royal-dim">
                    {new Date(h.updatedAt).toLocaleString("en-NG")}
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    data-testid={`ig-help-resolve-${h.sessionId}`}
                    onClick={() => resolve.mutate({ sessionId: h.sessionId })}
                    disabled={resolve.isPending}
                    className="border border-royal-line px-4 py-2 text-xs font-semibold text-royal-cream transition-colors hover:border-royal-accent disabled:opacity-50"
                  >
                    Mark handled
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* conversation log */}
      <div className="mt-8 flex items-center justify-between">
        <p className={sectionTitle}>Conversation log</p>
        <button
          type="button"
          data-testid="ig-refresh"
          onClick={() => void logQ.refetch()}
          className="text-xs font-semibold text-royal-dim transition-colors hover:text-royal-accent"
        >
          Refresh
        </button>
      </div>
      <div className="mt-3 max-h-96 overflow-y-auto border border-royal-line/60" data-testid="ig-log">
        {!logQ.data ? (
          <p className="px-4 py-6 text-sm text-royal-dim">Loading…</p>
        ) : logQ.data.messages.length === 0 ? (
          <p className="px-4 py-6 text-sm text-royal-dim">
            No Instagram messages yet — they'll appear here as customers chat with the bot.
          </p>
        ) : (
          <div className="divide-y divide-royal-line/40">
            {logQ.data.messages.map((m) => (
              <div key={m.id} data-testid={`ig-msg-${m.id}`} className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-royal-dim">
                    {m.direction === "in" ? "📩 Customer" : "📤 Bot"} · IG ···{m.igSid.slice(-6)}
                    {m.kind !== "text" ? ` · ${m.kind}` : ""}
                  </p>
                  <p className="text-[10px] text-royal-dim/70">
                    {new Date(m.createdAt).toLocaleString("en-NG")}
                  </p>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-royal-cream/90">
                  {m.body.length > 300 ? `${m.body.slice(0, 300)}…` : m.body}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Scan-to-order QR (v49): encodes the wa.me chat link for the WhatsApp
 * business number. Print it for tables and the counter — customers scan and
 * land straight in the ordering chat. Download renders a fresh 1024px PNG.
 */
function WhatsappQrCard({
  businessNumber,
  canManage,
}: {
  businessNumber: string;
  canManage: boolean;
}) {
  const [qr, setQr] = useState("");
  const waLink = `https://wa.me/${businessNumber}?text=${encodeURIComponent(
    "Hello! I'd like to place an order.",
  )}`;

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(waLink, {
      width: 320,
      margin: 1,
      color: { dark: "#241033", light: "#FFFFFF" },
    }).then((url) => {
      if (!cancelled) setQr(url);
    });
    return () => {
      cancelled = true;
    };
  }, [waLink]);

  async function downloadPng() {
    const url = await QRCode.toDataURL(waLink, {
      width: 1024,
      margin: 2,
      color: { dark: "#241033", light: "#FFFFFF" },
    });
    const a = document.createElement("a");
    a.href = url;
    a.download = "royal-bite-whatsapp-qr.png";
    a.click();
  }

  if (!qr) return null;

  return (
    <div
      className="mt-8 flex flex-col items-start gap-5 border border-royal-line/60 p-5 sm:flex-row sm:items-center"
      data-testid="wa-qr-card"
    >
      <img
        src={qr}
        alt="Scan to order on WhatsApp"
        className="h-36 w-36 shrink-0"
        data-testid="wa-qr-image"
      />
      <div className="min-w-0 flex-1">
        <p className={`${sectionTitle} flex items-center gap-2`}>
          <QrCode className="h-3.5 w-3.5" /> Scan-to-order QR
        </p>
        <p className="mt-2 max-w-lg text-sm leading-6 text-royal-dim">
          Print this QR for tables and the counter — customers scan it and land
          straight in the WhatsApp ordering chat. The same QR also appears on
          the web shop's menu page.
        </p>
        <p className="mt-2 break-all font-mono text-xs text-royal-dim/70" data-testid="wa-qr-link">
          {waLink}
        </p>
        {canManage && (
          <button
            type="button"
            onClick={() => void downloadPng()}
            className="mt-4 flex items-center gap-2 border border-royal-line px-4 py-2 text-xs font-semibold text-royal-cream transition-colors hover:border-royal-accent"
            data-testid="wa-qr-download"
          >
            <Download className="h-3.5 w-3.5" />
            Download PNG for print
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Bank transfer (v49): the account customers see at checkout and on their
 * tracking page when they choose "Bank transfer". Superadmin only.
 */
function BankTransferSection() {
  const utils = trpc.useUtils();
  const query = trpc.ordering.bankTransferSettings.useQuery();
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [bankName, setBankName] = useState<string | null>(null);
  const [accountNumber, setAccountNumber] = useState<string | null>(null);
  const [accountName, setAccountName] = useState<string | null>(null);

  const data = query.data;
  const save = trpc.ordering.updateBankTransfer.useMutation({
    onSuccess: () => {
      void utils.ordering.bankTransferSettings.invalidate();
      setNotice({ kind: "ok", text: "Bank transfer settings saved." });
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  if (!data) {
    return (
      <div className="mt-12 border border-royal-line p-6" data-testid="bank-transfer-section">
        <p className={`${sectionTitle} flex items-center gap-2`}>
          <Landmark className="h-3.5 w-3.5" /> Bank transfer at checkout
        </p>
        <p className="mt-4 flex items-center gap-2 text-sm text-royal-dim">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      </div>
    );
  }

  const vEnabled = enabled ?? data.enabled;
  const vBankName = bankName ?? data.bankName;
  const vAccountNumber = accountNumber ?? data.accountNumber;
  const vAccountName = accountName ?? data.accountName;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    save.mutate({
      enabled: vEnabled,
      bankName: vBankName,
      accountNumber: vAccountNumber,
      accountName: vAccountName,
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-12 border border-royal-line p-6"
      data-testid="bank-transfer-section"
    >
      <p className={`${sectionTitle} flex items-center gap-2`}>
        <Landmark className="h-3.5 w-3.5" /> Bank transfer at checkout
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-royal-dim">
        Many customers prefer a direct transfer. When enabled, checkout shows a{" "}
        <span className="text-royal-cream">Bank transfer</span> option with these
        account details, and the customer's tracking page repeats them until the
        order is paid. Confirm transfers from the Money page, then settle the
        order as usual.{" "}
        {data.ready ? (
          <span className="text-emerald-400">Transfer option is live on the shop.</span>
        ) : (
          <span className="text-amber-300">
            Not live yet — enable it and fill in all three fields.
          </span>
        )}
      </p>

      <div className="mt-6">
        <label className="flex cursor-pointer items-start gap-3 border border-royal-line/60 p-4">
          <input
            data-testid="transfer-enabled"
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-[#9333EA]"
            checked={vEnabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-semibold text-royal-cream">
              Offer bank transfer at checkout
            </span>
            <span className="mt-0.5 block text-xs text-royal-dim">
              Customers see the account details and mark the transfer themselves
            </span>
          </span>
        </label>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-3">
        <label className="block">
          <span className={labelCls}>Bank name</span>
          <input
            data-testid="transfer-bank-name"
            className={inputCls}
            value={vBankName}
            onChange={(e) => setBankName(e.target.value)}
            placeholder="e.g. GTBank"
            autoComplete="off"
          />
        </label>
        <label className="block">
          <span className={labelCls}>Account number</span>
          <input
            data-testid="transfer-account-number"
            className={inputCls}
            value={vAccountNumber}
            onChange={(e) => setAccountNumber(e.target.value.replace(/[^\d]/g, "").slice(0, 10))}
            placeholder="0123456789"
            inputMode="numeric"
            autoComplete="off"
          />
        </label>
        <label className="block">
          <span className={labelCls}>Account name</span>
          <input
            data-testid="transfer-account-name"
            className={inputCls}
            value={vAccountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="Royal Bite Kitchen"
            autoComplete="off"
          />
        </label>
      </div>

      {notice && (
        <p
          data-testid="transfer-notice"
          className={`mt-5 text-sm ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
        >
          {notice.text}
        </p>
      )}
      <button
        data-testid="transfer-save"
        type="submit"
        disabled={save.isPending}
        className="mt-5 flex items-center gap-2 bg-royal-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-accent disabled:opacity-50"
      >
        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
        Save transfer settings
      </button>
    </form>
  );
}

/**
 * Google sign-in (v49): paste the OAuth client id from Google Cloud Console.
 * Until a live id is stored, the shop shows an honest "at launch" state on
 * the Google button. Superadmin only.
 */
function SmsOtpSection() {
  const utils = trpc.useUtils();
  const query = trpc.ordering.smsSettings.useQuery();
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [provider, setProvider] = useState<"none" | "termii" | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [senderId, setSenderId] = useState<string | null>(null);

  const data = query.data;
  const save = trpc.ordering.updateSmsSettings.useMutation({
    onSuccess: () => {
      void utils.ordering.smsSettings.invalidate();
      setApiKey("");
      setNotice({ kind: "ok", text: "SMS settings saved." });
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  if (!data) {
    return (
      <div className="mt-12 border border-royal-line p-6" data-testid="sms-otp-section">
        <p className={`${sectionTitle} flex items-center gap-2`}>
          <MessageSquareText className="h-3.5 w-3.5" /> Customer login codes (SMS)
        </p>
        <p className="mt-4 flex items-center gap-2 text-sm text-royal-dim">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      </div>
    );
  }

  const vProvider = provider ?? data.provider;
  const vSenderId = senderId ?? data.senderId;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    save.mutate({ provider: vProvider, termiiApiKey: apiKey, senderId: vSenderId });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-12 border border-royal-line p-6"
      data-testid="sms-otp-section"
    >
      <p className={`${sectionTitle} flex items-center gap-2`}>
        <MessageSquareText className="h-3.5 w-3.5" /> Customer login codes (SMS)
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-royal-dim">
        Customers sign in to the shop with a 6-digit code sent to their phone.
        Without a provider the code only shows in test mode — connect{" "}
        <span className="text-royal-cream">Termii</span> (termii.com) to send
        real SMS.{" "}
        {data.ready ? (
          <span className="text-emerald-400">Live — customers receive real SMS codes.</span>
        ) : (
          <span className="text-amber-300">
            Test mode — codes are not sent by SMS yet.
          </span>
        )}
      </p>

      <div className="mt-6 grid gap-6 md:grid-cols-3">
        <div>
          <label className={labelCls} htmlFor="sms-provider">Provider</label>
          <select
            id="sms-provider"
            data-testid="sms-provider"
            className={inputCls}
            value={vProvider}
            onChange={(e) => setProvider(e.target.value as "none" | "termii")}
          >
            <option value="none">None (test mode)</option>
            <option value="termii">Termii</option>
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="sms-api-key">
            Termii API key{data.termiiApiKeyMasked ? ` (saved: ${data.termiiApiKeyMasked})` : ""}
          </label>
          <input
            id="sms-api-key"
            data-testid="sms-api-key"
            className={inputCls}
            type="password"
            autoComplete="off"
            placeholder={data.termiiApiKeyMasked ? "Leave blank to keep saved key" : "Paste API key"}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="sms-sender-id">Sender ID (max 11 letters)</label>
          <input
            id="sms-sender-id"
            data-testid="sms-sender-id"
            className={inputCls}
            maxLength={11}
            value={vSenderId}
            onChange={(e) => setSenderId(e.target.value)}
          />
        </div>
      </div>

      <div className="mt-6 flex items-center gap-4">
        <button
          type="submit"
          disabled={save.isPending}
          className="border border-royal-accent bg-royal-accent/10 px-6 py-2.5 text-xs font-bold uppercase tracking-[0.2em] text-royal-accent transition-colors hover:bg-royal-accent hover:text-white disabled:opacity-50"
          data-testid="sms-save"
        >
          {save.isPending ? "Saving…" : "Save SMS settings"}
        </button>
        {notice && (
          <p className={`text-xs ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}>
            {notice.text}
          </p>
        )}
      </div>
    </form>
  );
}

function GoogleAuthSection() {
  const utils = trpc.useUtils();
  const query = trpc.ordering.googleAuthSettings.useQuery();
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);

  const data = query.data;
  const save = trpc.ordering.updateGoogleAuth.useMutation({
    onSuccess: () => {
      void utils.ordering.googleAuthSettings.invalidate();
      setNotice({ kind: "ok", text: "Google sign-in settings saved." });
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  if (!data) {
    return (
      <div className="mt-12 border border-royal-line p-6" data-testid="google-auth-section">
        <p className={`${sectionTitle} flex items-center gap-2`}>
          <KeyRound className="h-3.5 w-3.5" /> Customer Google sign-in
        </p>
        <p className="mt-4 flex items-center gap-2 text-sm text-royal-dim">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      </div>
    );
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    save.mutate({ clientId: (clientId ?? data!.clientId).trim() });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-12 border border-royal-line p-6"
      data-testid="google-auth-section"
    >
      <p className={`${sectionTitle} flex items-center gap-2`}>
        <KeyRound className="h-3.5 w-3.5" /> Customer Google sign-in
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-royal-dim">
        Lets customers sign into the web shop with their Google account (phone
        number is still collected once, so the kitchen can reach them). Create
        a Web client in Google Cloud Console, add this site's origin, and paste
        the client id here.{" "}
        {data.live ? (
          <span className="text-emerald-400">Live — the Google button is active on the shop.</span>
        ) : (
          <span className="text-amber-300">
            Not configured — the shop shows the Google button as "available at launch".
          </span>
        )}
      </p>

      <label className="mt-6 block">
        <span className={labelCls}>Google OAuth client id</span>
        <input
          data-testid="google-client-id"
          className={inputCls}
          value={clientId ?? data.clientId}
          onChange={(e) => setClientId(e.target.value)}
          placeholder="…apps.googleusercontent.com"
          autoComplete="off"
        />
        <span className="mt-1 block text-xs text-royal-dim/70">
          Leave empty to keep Google sign-in switched off.
        </span>
      </label>

      {notice && (
        <p
          data-testid="google-auth-notice"
          className={`mt-5 text-sm ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
        >
          {notice.text}
        </p>
      )}
      <button
        data-testid="google-auth-save"
        type="submit"
        disabled={save.isPending}
        className="mt-5 flex items-center gap-2 bg-royal-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-accent disabled:opacity-50"
      >
        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
        Save Google sign-in
      </button>
    </form>
  );
}

export default function SettingsPage() {  const settingsQuery = trpc.settings.get.useQuery();  if (!settingsQuery.data) {
    return (
      <div className="mx-auto max-w-4xl">
        <p className={sectionTitle}>Settings · Restaurant</p>
        <p className="mt-6 flex items-center gap-2 text-sm text-royal-dim">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading settings…
        </p>
      </div>
    );
  }
  return <SettingsForm initial={settingsQuery.data} />;
}

function SettingsForm({ initial }: { initial: SettingsData }) {
  const { user } = useAuth();
  const perms = usePerms();
  const utils = trpc.useUtils();
  const updateMutation = trpc.settings.update.useMutation({
    onSuccess: (data) => {
      // settings.update returns only the business fields — merge so the
      // expenseApproval policy already in the cache is preserved.
      utils.settings.get.setData(undefined, (prev) =>
        prev ? { ...prev, ...data } : { ...data, expenseApproval: initial.expenseApproval },
      );
      setNotice({ kind: "ok", text: "Settings saved. New receipts will use them right away." });
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  const [name, setName] = useState(initial.businessName || DEFAULT_SETTINGS.businessName);
  const [address, setAddress] = useState(initial.businessAddress);
  const [phone, setPhone] = useState(initial.businessPhone);
  const [footer, setFooter] = useState(initial.receiptFooter || DEFAULT_SETTINGS.receiptFooter);
  const [showAddress, setShowAddress] = useState(initial.receiptShowAddress);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    updateMutation.mutate({
      businessName: name,
      businessAddress: address,
      businessPhone: phone,
      receiptFooter: footer,
      receiptShowAddress: showAddress,
    });
  }
  return (
    <div className="mx-auto max-w-4xl">
      <p className={sectionTitle}>Settings · Restaurant</p>
      <p className="mt-2 text-sm text-royal-dim">
        Your restaurant profile and how receipts look. These details print on
        every customer receipt.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 grid gap-8 lg:grid-cols-2">
        {/* left: form */}
        <div className="space-y-8">
          <div className="border border-royal-line p-6">
            <p className={sectionTitle}>Restaurant profile</p>
            <label className="mt-6 block">
              <span className={labelCls}>Business name</span>
              <input
                data-testid="settings-business-name"
                className={inputCls}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                required
              />
            </label>
            <label className="mt-6 block">
              <span className={labelCls}>Address</span>
              <input
                data-testid="settings-address"
                className={inputCls}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="12 Admiralty Way, Lekki"
                maxLength={200}
              />
            </label>
            <label className="mt-6 block">
              <span className={labelCls}>Phone</span>
              <input
                data-testid="settings-phone"
                className={inputCls}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0803 000 0000"
                maxLength={40}
              />
            </label>
          </div>

          <div className="border border-royal-line p-6">
            <p className={sectionTitle}>Receipt layout</p>
            <label className="mt-6 block">
              <span className={labelCls}>Receipt footer message</span>
              <input
                data-testid="settings-footer"
                className={inputCls}
                value={footer}
                onChange={(e) => setFooter(e.target.value)}
                maxLength={120}
              />
            </label>
            <label className="mt-6 flex cursor-pointer items-center gap-3">
              <input
                data-testid="settings-show-address"
                type="checkbox"
                className="h-4 w-4 accent-[#9333EA]"
                checked={showAddress}
                onChange={(e) => setShowAddress(e.target.checked)}
              />
              <span className="text-sm text-royal-cream">
                Show address on receipts
              </span>
            </label>

            {notice && (
              <p
                data-testid="settings-notice"
                className={`mt-6 text-sm ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
              >
                {notice.text}
              </p>
            )}
            <button
              data-testid="settings-save"
              type="submit"
              disabled={updateMutation.isPending}
              className="mt-6 flex items-center gap-2 bg-royal-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-royal-accent disabled:opacity-50"
            >
              {updateMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save settings
            </button>
          </div>
        </div>

        {/* right: live preview */}
        <div>
          <p className={sectionTitle}>Receipt preview</p>
          <div className="mt-4 border border-royal-line">
            <ReceiptPreview
              name={name}
              address={address}
              phone={phone}
              footer={footer}
              showAddress={showAddress}
            />
          </div>
          <p className="mt-3 text-xs text-royal-dim">
            This is exactly how the receipt header and footer will print —
            on paper and on the direct thermal printer.
          </p>
        </div>
      </form>

      {/* expense approval rules — superadmin only */}
      {user?.role === "superadmin" && (
        <ExpenseApprovalSection initial={initial.expenseApproval} />
      )}

      {/* online ordering — ordering domain (view reads, manage edits) */}
      {perms.has("ordering", "view") && <OrderingSection />}

      {/* delivery zones — same ordering domain, list editor */}
      {perms.has("ordering", "view") && <DeliveryZonesSection />}

      {/* online payments (Paystack) — superadmin only */}
      {user?.role === "superadmin" && <PaymentsSection />}

      {/* bank transfer at checkout — superadmin only */}
      {user?.role === "superadmin" && <BankTransferSection />}
      {user?.role === "superadmin" && <SmsOtpSection />}

      {/* customer Google sign-in — superadmin only */}
      {user?.role === "superadmin" && <GoogleAuthSection />}

      {/* WhatsApp bot — credentials superadmin-only; log for ordering:view */}
      {perms.has("ordering", "view") && <WhatsappSection />}
      {perms.has("ordering", "view") && <InstagramSection />}

      {/* management shortcuts */}
      <p className={`${sectionTitle} mt-12`}>More to manage</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {SHORTCUTS.map((s) => (
          <NavLink
            key={s.testid}
            data-testid={s.testid}
            to={s.to}
            className="group border border-royal-line p-5 transition-colors hover:border-royal-accent"
          >
            <s.icon className="h-5 w-5 text-royal-accent" />
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-royal-cream">
              {s.title}
              <ArrowRight className="h-3.5 w-3.5 text-royal-dim transition-transform group-hover:translate-x-0.5" />
            </p>
            <p className="mt-1 text-xs text-royal-dim">{s.body}</p>
          </NavLink>
        ))}
      </div>
    </div>
  );
}
