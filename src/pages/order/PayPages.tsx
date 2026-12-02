import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, Check, Loader2 } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { NOISE_BG, SHOP } from "./shopTheme";
import { PENDING_PAY_KEY } from "./CheckoutPage";
import { clearCart } from "./cart";

const LAST_ORDER_KEY = "rbk_shop_last_order";

/**
 * Payment return page — Paystack redirects here after checkout (and the dev
 * simulator sends us here too). We never trust the redirect: confirmPayment
 * verifies server-to-server (or reads the settled intent) before showing the
 * order. The webhook may settle first — either way the same order appears.
 */
export default function PayConfirmPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const reference = params.get("reference") ?? params.get("trxref") ?? "";
  const [attempts, setAttempts] = useState(0);
  const [failed, setFailed] = useState("");
  const started = useRef(false);

  const confirm = trpc.webshop.confirmPayment.useMutation({
    onSuccess: (res) => {
      if (res.status === "paid") {
        let phone = "";
        try {
          phone =
            (JSON.parse(sessionStorage.getItem(PENDING_PAY_KEY) ?? "null") as
              | { phone?: string }
              | null)?.phone ?? "";
          sessionStorage.removeItem(PENDING_PAY_KEY);
          sessionStorage.setItem(
            LAST_ORDER_KEY,
            JSON.stringify({ orderNo: res.orderNo, phone }),
          );
        } catch {
          /* tracking falls back to the manual form */
        }
        clearCart();
        navigate(`/order/track?no=${encodeURIComponent(res.orderNo)}`, { replace: true });
        return;
      }
      if (res.status === "failed" || res.status === "refunded") {
        setFailed(
          res.status === "refunded"
            ? "This payment was refunded."
            : "This payment did not go through — you have not been charged.",
        );
        return;
      }
      // Still pending: Paystack's webhook may be a beat behind the redirect.
      setAttempts((a) => a + 1);
    },
    onError: (err) => setFailed(err.message),
  });

  useEffect(() => {
    if (!reference || started.current) return;
    started.current = true;
    confirm.mutate({ reference });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference]);

  // Patiently re-check while the payment is genuinely in flight (live mode
  // only ever stays pending for the few seconds the webhook needs).
  useEffect(() => {
    if (attempts === 0 || attempts > 10 || failed) return;
    const t = setTimeout(() => confirm.mutate({ reference }), 2_000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempts, failed]);

  return (
    <div className="min-h-screen bg-[color:var(--shop-cream)] text-[color:var(--shop-ink)]" data-testid="pay-confirm-page">
      <header
        className="px-5 py-6"
        style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-4">
          <Link to="/order" aria-label="Back to menu">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-3xl uppercase tracking-tight">Payment</h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-16 pt-16 text-center">
        {failed ? (
          <div data-testid="pay-confirm-failed">
            <p className="font-display text-3xl uppercase tracking-tight" style={{ color: SHOP.orange }}>
              Payment not completed
            </p>
            <p className="mt-3 text-sm" style={{ color: SHOP.inkSoft }}>{failed}</p>
            <Link
              to="/order"
              className="mt-8 inline-block px-8 py-4 text-sm font-bold uppercase tracking-[0.25em]"
              style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
              data-testid="pay-confirm-back"
            >
              Back to the menu
            </Link>
          </div>
        ) : (
          <div data-testid="pay-confirm-pending">
            <Loader2 className="mx-auto h-10 w-10 animate-spin" style={{ color: SHOP.purple }} />
            <p className="mt-6 font-display text-3xl uppercase tracking-tight">
              Confirming your payment…
            </p>
            <p className="mt-3 text-sm" style={{ color: SHOP.inkSoft }}>
              This takes a few seconds — don't close this page.
            </p>
            {attempts > 10 && (
              <p className="mt-6 text-sm" style={{ color: SHOP.inkSoft }} data-testid="pay-confirm-slow">
                Still waiting for the bank. If you were charged, your order is safe —{" "}
                <Link to="/order/track" className="font-semibold underline underline-offset-4">
                  track it here
                </Link>{" "}
                with your phone number.
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

/**
 * DEV-ONLY payment simulator — shown by the shop when online payments are
 * enabled but no live Paystack key is configured yet (mirrors the OTP
 * dev-code pattern). The server hard-refuses these calls in live mode.
 */
export function DevPayPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const reference = params.get("ref") ?? "";
  const [error, setError] = useState("");

  const simulate = trpc.webshop.devSimulatePayment.useMutation({
    onSuccess: (res) => {
      if (res.status === "paid") {
        navigate(`/order/pay/confirm?reference=${encodeURIComponent(reference)}`, { replace: true });
      } else {
        navigate(`/order/pay/confirm?reference=${encodeURIComponent(reference)}`, { replace: true });
      }
    },
    onError: (err) => setError(err.message),
  });

  return (
    <div className="min-h-screen bg-[color:var(--shop-cream)] text-[color:var(--shop-ink)]" data-testid="pay-dev-page">
      <header
        className="px-5 py-6"
        style={{ background: SHOP.ink, backgroundImage: NOISE_BG, color: SHOP.cream }}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-4">
          <Link to="/order" aria-label="Back to menu">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-3xl uppercase tracking-tight">Test payment</h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-16 pt-10">
        <p
          className="px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.2em]"
          style={{ background: SHOP.orange, color: SHOP.cream }}
          data-testid="pay-dev-banner"
        >
          Test mode — no real money moves. Add live Paystack keys in Settings to go live.
        </p>
        <p className="mt-6 text-sm" style={{ color: SHOP.inkSoft }}>
          Payment reference
        </p>
        <p className="font-mono text-lg font-bold" data-testid="pay-dev-reference">{reference}</p>

        {error && (
          <p className="mt-5 px-3 py-2.5 text-sm font-semibold" style={{ background: SHOP.orange, color: SHOP.cream }} data-testid="pay-dev-error">
            {error}
          </p>
        )}

        <div className="mt-8 grid gap-3">
          <button
            type="button"
            onClick={() => simulate.mutate({ reference, outcome: "success" })}
            disabled={simulate.isPending || !reference}
            className="flex items-center justify-center gap-2 py-4 text-sm font-bold uppercase tracking-[0.25em] disabled:opacity-40"
            style={{ background: SHOP.purple, backgroundImage: NOISE_BG, color: SHOP.cream }}
            data-testid="pay-dev-success"
          >
            <Check className="h-4 w-4" />
            {simulate.isPending ? "Sending…" : "Simulate successful payment"}
          </button>
          <button
            type="button"
            onClick={() => simulate.mutate({ reference, outcome: "failure" })}
            disabled={simulate.isPending || !reference}
            className="py-4 text-sm font-bold uppercase tracking-[0.25em] disabled:opacity-40"
            style={{ border: `1px solid ${SHOP.line}`, color: SHOP.ink }}
            data-testid="pay-dev-fail"
          >
            Simulate failed payment
          </button>
        </div>
      </main>
    </div>
  );
}
