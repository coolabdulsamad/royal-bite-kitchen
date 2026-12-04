import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowUpRight, Loader2, ReceiptText } from "lucide-react";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { useCustomer } from "./customer";
import { APP, formatShopNaira } from "./shopTheme";

function when(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Transactions (v49) — the customer's payment history: each order with how
 * it was (or will be) settled — paid online, pay on handover, or an
 * awaiting bank transfer.
 */
export default function TransactionsPage() {
  const [customer] = useCustomer();
  const navigate = useNavigate();
  const ordersQ = trpc.webshop.myOrders.useQuery(
    { limit: 50 },
    { enabled: Boolean(customer), retry: false },
  );

  useEffect(() => {
    if (!customer) navigate("/order/account", { replace: true });
  }, [customer, navigate]);
  if (!customer) return null;

  const rows = ordersQ.data ?? [];
  const settledTotal = rows
    .filter((o) => o.paid && o.status !== "cancelled")
    .reduce((n, o) => n + o.totalKobo, 0);

  return (
    <AppShell title="Transactions" backTo="/order/account" backLabel="Account">
      <div className="mx-auto max-w-3xl px-5 pt-6 md:px-8" data-testid="transactions-page">
        <div
          className="flex items-center justify-between gap-3 rounded-2xl px-5 py-4"
          style={{ background: APP.night, color: APP.cream }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{ background: APP.nightSoft, border: `1px solid ${APP.nightLine}` }}
            >
              <ReceiptText className="h-5 w-5" style={{ color: APP.gold }} />
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-display text-2xl">Transactions</h1>
              <p className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-70">
                Your spending with us
              </p>
            </div>
          </div>
          {rows.length > 0 && (
            <div className="shrink-0 text-right" data-testid="transactions-total">
              <p className="font-display text-xl">{formatShopNaira(settledTotal)}</p>
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] opacity-70">settled</p>
            </div>
          )}
        </div>

        {ordersQ.isLoading ? (
          <div className="mt-10 flex items-center justify-center gap-2 text-sm" style={{ color: APP.inkSoft }}>
            <Loader2 className="h-4 w-4 animate-spin" /> Loading transactions…
          </div>
        ) : rows.length === 0 ? (
          <div
            className="mt-6 rounded-2xl border-2 border-dashed px-6 py-14 text-center"
            style={{ borderColor: APP.nightLine, background: "#fff" }}
            data-testid="transactions-empty"
          >
            <ReceiptText className="mx-auto h-8 w-8" style={{ color: APP.inkSoft }} />
            <p className="mt-3 text-sm font-bold" style={{ color: APP.night }}>
              No transactions yet
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed" style={{ color: APP.inkSoft }}>
              Every order you place shows up here with its payment status.
            </p>
            <Link
              to="/order"
              className="mt-5 inline-block rounded-full px-6 py-3 text-sm font-bold text-white"
              style={{ background: APP.purple }}
            >
              Place your first order
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-2.5">
            {rows.map((o) => {
              const cancelled = o.status === "cancelled";
              const payment = cancelled
                ? { label: "Cancelled", color: APP.inkSoft }
                : o.paid
                  ? { label: "Paid online", color: "#0F7B3D" }
                  : { label: "Pay on handover / transfer", color: APP.orange };
              return (
                <Link
                  key={o.orderId}
                  to={`/order/track?no=${o.orderNo}`}
                  className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
                  data-testid={`transaction-${o.orderNo}`}
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                    style={{ background: APP.cream, color: APP.purple }}
                  >
                    <ArrowUpRight className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold" style={{ color: APP.night }}>
                      {o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ") || `Order ${o.orderNo}`}
                    </span>
                    <span className="mt-0.5 block text-[11px]" style={{ color: APP.inkSoft }}>
                      {when(o.placedAt)} · {o.orderNo} ·{" "}
                      <span className="font-bold" style={{ color: payment.color }}>
                        {payment.label}
                      </span>
                    </span>
                  </span>
                  <span
                    className="shrink-0 text-sm font-bold"
                    style={{ color: cancelled ? APP.inkSoft : APP.night }}
                  >
                    {formatShopNaira(o.totalKobo)}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
