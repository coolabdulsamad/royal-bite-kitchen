import { useState } from "react";
import {
  Bike,
  Loader2,
  MapPin,
  RefreshCw,
  Wallet,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import { usePerms } from "@/lib/perms";
import { formatNaira } from "@contracts/money";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../api/router";

type Overview = inferRouterOutputs<AppRouter>["riders"]["overview"];
type RiderCard = Overview["riders"][number];

/**
 * Rider management (v57) — the fleet home: who is out delivering right now,
 * what each rider has earned (per-delivery commission), what we've paid out
 * and the balance we still owe. Payouts post a wages expense, so they land
 * on the ledger and the money reports automatically.
 */
export default function RidersPage() {
  const { has } = usePerms();
  const canManage = has("staff", "manage");
  const utils = trpc.useUtils();
  const overview = trpc.riders.overview.useQuery(undefined, {
    refetchInterval: 20_000,
  });
  const [selected, setSelected] = useState<RiderCard | null>(null);

  const data = overview.data;

  return (
    <div className="royal-scroll flex h-full min-h-0 flex-col overflow-y-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 border-b border-royal-line px-4 py-4 sm:px-6">
        <div>
          <h1 className="font-display text-2xl text-royal-cream">Riders</h1>
          <p className="mt-0.5 text-[10px] uppercase tracking-[0.25em] text-royal-dim">
            Fleet · earnings · payouts
          </p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          {data && (
            <p className="text-xs text-royal-dim">
              Pay per delivery:{" "}
              <span className="font-semibold text-royal-cream">
                {formatNaira(data.commissionKobo)}
              </span>
            </p>
          )}
          <button
            type="button"
            onClick={() => overview.refetch()}
            title="Refresh now"
            className="flex h-10 w-10 items-center justify-center border border-royal-line text-royal-dim transition-colors hover:border-royal-accent hover:text-royal-accent"
          >
            <RefreshCw
              className={`h-4 w-4 ${overview.isFetching ? "animate-spin" : ""}`}
              strokeWidth={1.75}
            />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 px-4 py-4 sm:px-6">
        {overview.isLoading && (
          <p className="flex items-center gap-2 py-16 justify-center text-sm text-royal-dim">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading fleet…
          </p>
        )}
        {overview.error && (
          <p className="py-16 text-center text-sm text-rose-400">{overview.error.message}</p>
        )}
        {data && data.riders.length === 0 && (
          <div className="py-16 text-center">
            <Bike className="mx-auto h-10 w-10 text-royal-dim/40" strokeWidth={1.25} />
            <p className="mt-4 text-sm text-royal-dim">
              No rider accounts yet — create them on the Staff page with the{" "}
              <span className="text-royal-cream">rider</span> role.
            </p>
          </div>
        )}

        {data && data.riders.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.riders.map((r) => (
              <button
                key={r.id}
                type="button"
                data-testid={`rider-card-${r.id}`}
                onClick={() => setSelected(r)}
                className="border border-royal-line bg-royal-surface/60 p-4 text-left transition-colors hover:border-royal-accent"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg text-royal-cream">{r.name}</p>
                    <p className="text-xs text-royal-dim">
                      {r.staffCode}
                      {r.phone ? ` · ${r.phone}` : ""}
                      {!r.active && (
                        <span className="ml-2 border border-rose-400/50 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-rose-300">
                          Inactive
                        </span>
                      )}
                    </p>
                  </div>
                  {r.liveLocation && (
                    <span
                      title={`On ${r.liveLocation.orderNo} — live on the tracking map`}
                      className="flex shrink-0 items-center gap-1 border border-emerald-400/50 bg-emerald-400/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-emerald-300"
                    >
                      <MapPin className="h-3 w-3" strokeWidth={2} />
                      Live
                    </span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="border border-royal-line/60 py-2">
                    <p className="text-sm font-semibold text-royal-cream">{r.deliveringNow}</p>
                    <p className="text-[9px] uppercase tracking-[0.1em] text-royal-dim">On road</p>
                  </div>
                  <div className="border border-royal-line/60 py-2">
                    <p className="text-sm font-semibold text-royal-cream">{r.offersOpen}</p>
                    <p className="text-[9px] uppercase tracking-[0.1em] text-royal-dim">Offers</p>
                  </div>
                  <div className="border border-royal-line/60 py-2">
                    <p className="text-sm font-semibold text-royal-cream">{r.deliveriesDone}</p>
                    <p className="text-[9px] uppercase tracking-[0.1em] text-royal-dim">Done</p>
                  </div>
                </div>

                <div className="mt-3 space-y-1 border-t border-royal-line/60 pt-3 text-xs">
                  <p className="flex justify-between text-royal-dim">
                    <span>Earned ({formatNaira(data.commissionKobo)} × {r.deliveriesDone})</span>
                    <span className="text-royal-cream">{formatNaira(r.earnedKobo)}</span>
                  </p>
                  <p className="flex justify-between text-royal-dim">
                    <span>Paid out ({r.payoutCount})</span>
                    <span className="text-royal-cream">{formatNaira(r.paidOutKobo)}</span>
                  </p>
                  <p className="flex justify-between text-royal-dim">
                    <span>Balance owed</span>
                    <span
                      className={`font-semibold ${
                        r.balanceKobo > 0 ? "text-amber-300" : "text-emerald-300"
                      }`}
                    >
                      {formatNaira(r.balanceKobo)}
                    </span>
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <RiderDetail
          rider={selected}
          canManage={canManage}
          onClose={() => setSelected(null)}
          onPaid={() => {
            utils.riders.overview.invalidate();
            utils.riders.payouts.invalidate({ riderId: selected.id });
          }}
        />
      )}
    </div>
  );
}

function RiderDetail({
  rider,
  canManage,
  onClose,
  onPaid,
}: {
  rider: RiderCard;
  canManage: boolean;
  onClose: () => void;
  onPaid: () => void;
}) {
  const [tab, setTab] = useState<"deliveries" | "payouts">("deliveries");
  const history = trpc.riders.history.useQuery({ riderId: rider.id });
  const payouts = trpc.riders.payouts.useQuery({ riderId: rider.id });

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "bank_pos" | "transfer">("cash");
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const record = trpc.riders.recordPayout.useMutation({
    onSuccess: (r) => {
      setNotice({
        kind: "ok",
        text:
          r.status === "approved"
            ? `Paid ${formatNaira(r.amountKobo)} — posted to the ledger.`
            : `Payout ${formatNaira(r.amountKobo)} queued — waiting for expense approval.`,
      });
      setAmount("");
      setNote("");
      onPaid();
    },
    onError: (err) => setNotice({ kind: "err", text: err.message }),
  });

  return (
    <div className="fixed inset-0 z-40 flex items-stretch justify-end sm:items-center sm:justify-center sm:p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="royal-scroll relative flex max-h-full w-full max-w-2xl flex-col overflow-y-auto border border-royal-line bg-royal-bg p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-royal-dim">
              Rider
            </p>
            <p className="mt-1 font-display text-2xl text-royal-cream">{rider.name}</p>
            <p className="text-xs text-royal-dim">
              {rider.staffCode}
              {rider.phone ? ` · ${rider.phone}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center border border-royal-line text-royal-dim transition-colors hover:text-royal-cream"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Money summary */}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="border border-royal-line/60 py-3">
            <p className="text-sm font-semibold text-royal-cream">{formatNaira(rider.earnedKobo)}</p>
            <p className="text-[9px] uppercase tracking-[0.1em] text-royal-dim">Earned</p>
          </div>
          <div className="border border-royal-line/60 py-3">
            <p className="text-sm font-semibold text-royal-cream">{formatNaira(rider.paidOutKobo)}</p>
            <p className="text-[9px] uppercase tracking-[0.1em] text-royal-dim">Paid</p>
          </div>
          <div className="border border-royal-line/60 py-3">
            <p
              className={`text-sm font-semibold ${
                rider.balanceKobo > 0 ? "text-amber-300" : "text-emerald-300"
              }`}
            >
              {formatNaira(rider.balanceKobo)}
            </p>
            <p className="text-[9px] uppercase tracking-[0.1em] text-royal-dim">Balance</p>
          </div>
        </div>

        {rider.liveLocation && (
          <p className="mt-3 flex items-center gap-2 border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-300">
            <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            On the road with {rider.liveLocation.orderNo} — last fix{" "}
            {rider.liveLocation.at
              ? new Date(rider.liveLocation.at).toLocaleTimeString("en-NG", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "—"}
            {rider.liveLocation.at && (
              <a
                className="underline"
                href={`https://www.google.com/maps?q=${rider.liveLocation.lat},${rider.liveLocation.lng}`}
                target="_blank"
                rel="noreferrer"
              >
                Open map
              </a>
            )}
          </p>
        )}

        {/* Record a payout */}
        {canManage && (
          <form
            className="mt-4 border border-royal-line/60 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              setNotice(null);
              record.mutate({
                riderId: rider.id,
                amount: Number(amount) || 0,
                method,
                note: note.trim(),
              });
            }}
          >
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim">
              <Wallet className="h-3.5 w-3.5" strokeWidth={1.75} /> Pay {rider.name.split(" ")[0]}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="text-[10px] uppercase tracking-[0.15em] text-royal-dim">Amount (₦)</span>
                <input
                  data-testid="payout-amount"
                  className="mt-1 w-full border border-royal-line bg-transparent px-3 py-2 text-sm text-royal-cream focus:border-royal-accent focus:outline-none"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                  inputMode="decimal"
                  placeholder={String((rider.balanceKobo / 100).toFixed(0))}
                />
              </label>
              <label className="block">
                <span className="text-[10px] uppercase tracking-[0.15em] text-royal-dim">Method</span>
                <select
                  data-testid="payout-method"
                  className="mt-1 w-full border border-royal-line bg-royal-bg px-3 py-2 text-sm text-royal-cream focus:border-royal-accent focus:outline-none"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as typeof method)}
                >
                  <option value="cash">Cash</option>
                  <option value="bank_pos">POS / card</option>
                  <option value="transfer">Bank transfer</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] uppercase tracking-[0.15em] text-royal-dim">Note</span>
                <input
                  data-testid="payout-note"
                  className="mt-1 w-full border border-royal-line bg-transparent px-3 py-2 text-sm text-royal-cream focus:border-royal-accent focus:outline-none"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Week 12 deliveries"
                />
              </label>
            </div>
            {notice && (
              <p
                data-testid="payout-notice"
                className={`mt-3 text-xs ${notice.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
              >
                {notice.text}
              </p>
            )}
            <button
              data-testid="payout-submit"
              type="submit"
              disabled={
                record.isPending || (Number(amount) || 0) <= 0 || note.trim().length < 3
              }
              className="mt-3 flex items-center gap-2 bg-royal-primary px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-white transition-colors hover:bg-royal-accent disabled:opacity-40"
            >
              {record.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Record payout
            </button>
            <p className="mt-2 text-[10px] text-royal-dim/70">
              Posts a wages expense — shows up on the Money page, ledger and reports.
              Large payouts may need expense approval first.
            </p>
          </form>
        )}

        {/* Tabs */}
        <div className="mt-5 flex gap-2">
          {(["deliveries", "payouts"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-full border px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.15em] transition-colors ${
                tab === t
                  ? "border-royal-accent bg-royal-accent text-royal-bg"
                  : "border-royal-line text-royal-dim hover:text-royal-cream"
              }`}
            >
              {t === "deliveries" ? "Deliveries" : "Payouts"}
            </button>
          ))}
        </div>

        {tab === "deliveries" && (
          <div className="mt-3 border border-royal-line/60" data-testid="rider-history">
            {!history.data ? (
              <p className="px-4 py-6 text-sm text-royal-dim">Loading…</p>
            ) : history.data.length === 0 ? (
              <p className="px-4 py-6 text-sm text-royal-dim">
                No completed deliveries yet.
              </p>
            ) : (
              <div className="divide-y divide-royal-line/40">
                {history.data.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-royal-cream">
                        {h.orderNo}
                        <span className="ml-2 text-xs font-normal text-royal-dim">
                          {h.customerName}
                        </span>
                      </p>
                      <p className="truncate text-xs text-royal-dim">
                        {h.deliveryZone ?? "—"} · {h.deliveryAddress}
                      </p>
                    </div>
                    <div className="shrink-0 text-right text-xs text-royal-dim">
                      <p>{formatNaira(h.totalKobo)}</p>
                      <p>{new Date(h.updatedAt).toLocaleDateString("en-NG")}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "payouts" && (
          <div className="mt-3 border border-royal-line/60" data-testid="rider-payouts">
            {!payouts.data ? (
              <p className="px-4 py-6 text-sm text-royal-dim">Loading…</p>
            ) : payouts.data.length === 0 ? (
              <p className="px-4 py-6 text-sm text-royal-dim">No payouts recorded yet.</p>
            ) : (
              <div className="divide-y divide-royal-line/40">
                {payouts.data.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-royal-cream">
                        {formatNaira(p.amountKobo)}
                      </p>
                      <p className="truncate text-xs text-royal-dim">
                        {p.note} · by {p.createdByName ?? "—"}
                      </p>
                    </div>
                    <p className="shrink-0 text-xs text-royal-dim">
                      {new Date(p.createdAt).toLocaleDateString("en-NG")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
