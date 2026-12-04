import { useState } from "react";
import { Link } from "react-router";
import { Check, Gift, Share2, TicketPercent } from "lucide-react";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { APP } from "./shopTheme";

/**
 * Promos & referrals (v49) — an honest page: no fake discounts. The referral
 * card shares the shop link (Web Share API with copy fallback); the promos
 * section says plainly when nothing is running.
 */
export default function PromosPage() {
  const catalog = trpc.webshop.catalog.useQuery(undefined, { staleTime: 60_000 });
  const businessName = catalog.data?.businessName ?? "Royal Bite Kitchen";
  const [copied, setCopied] = useState(false);

  const shopUrl = `${window.location.origin}/order`;

  async function share() {
    const payload = {
      title: businessName,
      text: `Order delicious food from ${businessName} — fast delivery, easy online payment.`,
      url: shopUrl,
    };
    if (navigator.share) {
      try {
        await navigator.share(payload);
        return;
      } catch {
        /* user dismissed — fall through to copy */
      }
    }
    try {
      await navigator.clipboard.writeText(`${payload.text}\n${payload.url}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable — nothing else honest to do */
    }
  }

  return (
    <AppShell title="Promos & referrals" backTo="/order/account" backLabel="Account">
      <div className="mx-auto max-w-3xl px-5 pt-6 md:px-8" data-testid="promos-page">
        <div
          className="flex items-center gap-3 rounded-2xl px-5 py-4"
          style={{ background: APP.night, color: APP.cream }}
        >
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ background: APP.nightSoft, border: `1px solid ${APP.nightLine}` }}
          >
            <TicketPercent className="h-5 w-5" style={{ color: APP.gold }} />
          </span>
          <div>
            <h1 className="font-display text-2xl">Promos & referrals</h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-70">
              Deals and sharing
            </p>
          </div>
        </div>

        {/* Referral card */}
        <div
          className="mt-6 rounded-2xl p-6 text-center"
          style={{ background: APP.nightSoft, color: APP.cream }}
          data-testid="referral-card"
        >
          <Gift className="mx-auto h-8 w-8" style={{ color: APP.gold }} />
          <p className="mt-3 font-display text-xl">Tell a friend about {businessName}</p>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed opacity-80">
            Good food travels by word of mouth. Share our menu link with friends and family.
          </p>
          <button
            type="button"
            onClick={() => void share()}
            className="mt-4 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white"
            style={{ background: APP.orange }}
            data-testid="referral-share"
          >
            {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
            {copied ? "Link copied" : "Share the menu"}
          </button>
        </div>

        {/* Active promos — honest empty state */}
        <div
          className="mt-6 rounded-2xl border-2 border-dashed px-6 py-10 text-center"
          style={{ borderColor: APP.nightLine, background: "#fff" }}
          data-testid="promos-empty"
        >
          <TicketPercent className="mx-auto h-7 w-7" style={{ color: APP.inkSoft }} />
          <p className="mt-2 text-sm font-bold" style={{ color: APP.night }}>
            No active promos right now
          </p>
          <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed" style={{ color: APP.inkSoft }}>
            When we run a discount or free-delivery weekend, it will appear here first.
          </p>
          <Link
            to="/order"
            className="mt-4 inline-block text-xs font-bold underline"
            style={{ color: APP.purple }}
          >
            Back to the menu
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
