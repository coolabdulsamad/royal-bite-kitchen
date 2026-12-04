import { useState } from "react";
import { Link } from "react-router";
import {
  ChevronDown,
  Clock,
  HelpCircle,
  MapPin,
  MessageCircle,
  Phone,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { APP } from "./shopTheme";

const FAQS = [
  {
    q: "How do I track my order?",
    a: "Open “My orders” from your account or the menu page — every order shows its live status from placed to delivered. You can also tap any notification to jump straight to tracking.",
  },
  {
    q: "What payment methods can I use?",
    a: "Pay online by card at checkout, transfer directly to our bank account (the details appear at checkout and on your tracking page), or simply pay when you receive your food.",
  },
  {
    q: "Can I save my delivery address?",
    a: "Yes — sign in, then open Saved addresses from your account. Save home and work once with a map pin, and checkout preselects your default address every time.",
  },
  {
    q: "How do I reorder a previous meal?",
    a: "Open My orders, find the order and tap “Order again”. We rebuild your cart with today's prices — anything no longer on the menu is flagged instead of failing the whole order.",
  },
  {
    q: "Can I order through WhatsApp?",
    a: "Absolutely. Tap the WhatsApp card on the menu page or the chat button below — your message opens with us directly and we take it from there.",
  },
];

/**
 * Help & support (v49) — real contact channels (call, WhatsApp), business
 * hours and address from settings, plus a small honest FAQ.
 */
export default function HelpPage() {
  const catalog = trpc.webshop.catalog.useQuery(undefined, { staleTime: 60_000 });
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const phone = catalog.data?.businessPhone ?? "";
  const whatsapp = catalog.data?.whatsappNumber ?? "";
  const address = catalog.data?.businessAddress ?? "";
  const hours = catalog.data?.hours ?? "";

  return (
    <AppShell title="Help & support" backTo="/order/account" backLabel="Account">
      <div className="mx-auto max-w-3xl px-5 pt-6 md:px-8" data-testid="help-page">
        <div
          className="flex items-center gap-3 rounded-2xl px-5 py-4"
          style={{ background: APP.night, color: APP.cream }}
        >
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ background: APP.nightSoft, border: `1px solid ${APP.nightLine}` }}
          >
            <HelpCircle className="h-5 w-5" style={{ color: APP.gold }} />
          </span>
          <div>
            <h1 className="font-display text-2xl">Help & support</h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-70">
              We reply fast
            </p>
          </div>
        </div>

        {/* Contact cards */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {phone && (
            <a
              href={`tel:${phone.replace(/\s/g, "")}`}
              className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
              data-testid="help-call"
            >
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                style={{ background: APP.cream, color: APP.purple }}
              >
                <Phone className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold" style={{ color: APP.night }}>
                  Call us
                </span>
                <span className="block truncate text-xs" style={{ color: APP.inkSoft }}>
                  {phone}
                </span>
              </span>
            </a>
          )}
          {whatsapp && (
            <a
              href={`https://wa.me/${whatsapp}?text=${encodeURIComponent("Hello! I need help with an order.")}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
              data-testid="help-whatsapp"
            >
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                style={{ background: APP.cream, color: "#25D366" }}
              >
                <MessageCircle className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold" style={{ color: APP.night }}>
                  Chat on WhatsApp
                </span>
                <span className="block truncate text-xs" style={{ color: APP.inkSoft }}>
                  Fastest replies, 7 days a week
                </span>
              </span>
            </a>
          )}
        </div>

        {/* Hours & address */}
        {(hours || address) && (
          <div className="mt-3 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]">
            {hours && (
              <p className="flex items-center gap-2 text-xs" style={{ color: APP.inkSoft }}>
                <Clock className="h-4 w-4 shrink-0" style={{ color: APP.purple }} />
                <span>
                  <span className="font-bold" style={{ color: APP.night }}>Open:</span> {hours}
                </span>
              </p>
            )}
            {address && (
              <p className="mt-2 flex items-start gap-2 text-xs" style={{ color: APP.inkSoft }}>
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: APP.purple }} />
                <span>
                  <span className="font-bold" style={{ color: APP.night }}>Find us:</span> {address}
                </span>
              </p>
            )}
          </div>
        )}

        {/* FAQ */}
        <h2 className="mt-8 text-[10px] font-bold uppercase tracking-[0.25em]" style={{ color: APP.inkSoft }}>
          Frequently asked
        </h2>
        <div className="mt-3 space-y-2.5">
          {FAQS.map((f, i) => {
            const open = openFaq === i;
            return (
              <div
                key={f.q}
                className="overflow-hidden rounded-2xl bg-white shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
                data-testid={`faq-${i}`}
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : i)}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left"
                  data-testid={`faq-toggle-${i}`}
                >
                  <span className="text-sm font-bold" style={{ color: APP.night }}>
                    {f.q}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
                    style={{ color: APP.inkSoft }}
                  />
                </button>
                {open && (
                  <p className="px-4 pb-4 text-xs leading-6" style={{ color: APP.inkSoft }}>
                    {f.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <p className="mt-8 text-center text-[11px]" style={{ color: APP.inkSoft }}>
          Something else?{" "}
          <Link to="/order/track" className="font-bold underline" style={{ color: APP.purple }}>
            Track an order
          </Link>{" "}
          or{" "}
          <Link to="/order" className="font-bold underline" style={{ color: APP.purple }}>
            back to the menu
          </Link>
          .
        </p>
      </div>
    </AppShell>
  );
}
