import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ArrowRight, ChefHat, Store } from "lucide-react";
import { APP } from "@/pages/order/shopTheme";

export const WELCOMED_KEY = "rbk_welcomed";

/**
 * Splash screen — shown briefly on every cold boot of the installed app
 * (APK / home-screen PWA). Never shown in a normal browser tab.
 */
export function AppSplash() {
  const [phase, setPhase] = useState<"show" | "fade" | "gone">("show");

  useEffect(() => {
    const fade = setTimeout(() => setPhase("fade"), 1200);
    const gone = setTimeout(() => setPhase("gone"), 1650);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center transition-opacity duration-500"
      style={{
        background: `radial-gradient(120% 120% at 50% 0%, ${APP.nightSoft} 0%, ${APP.night} 55%, #0D0620 100%)`,
        opacity: phase === "fade" ? 0 : 1,
      }}
      aria-hidden="true"
      data-testid="app-splash"
    >
      <img
        src="/logo.jpeg"
        alt="Royal Bite Kitchen"
        className="h-28 w-28 rounded-3xl object-cover shadow-[0_18px_50px_rgba(0,0,0,0.5)]"
      />
      <p
        className="mt-6 font-display text-3xl tracking-wide"
        style={{ color: APP.cream }}
      >
        Royal Bite Kitchen
      </p>
      <p
        className="mt-2 text-[11px] font-bold uppercase tracking-[0.35em]"
        style={{ color: APP.gold }}
      >
        Fresh meals · Fast delivery
      </p>
    </div>
  );
}

/**
 * Welcome page — first launch of the installed customer app only.
 * "Start ordering" / "Login or sign up" both mark the app as welcomed so
 * the next boot goes straight into the shop.
 */
export function WelcomePage() {
  const navigate = useNavigate();

  const enter = (to: string) => {
    try {
      localStorage.setItem(WELCOMED_KEY, "1");
    } catch {
      /* ignore */
    }
    navigate(to, { replace: true });
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col overflow-y-auto"
      style={{
        background: `radial-gradient(120% 120% at 50% 0%, ${APP.nightSoft} 0%, ${APP.night} 55%, #0D0620 100%)`,
      }}
      data-testid="welcome-page"
    >
      <div className="flex flex-1 flex-col items-center justify-center px-8 py-12 text-center">
        <img
          src="/logo.jpeg"
          alt="Royal Bite Kitchen"
          className="h-32 w-32 rounded-[2rem] object-cover shadow-[0_18px_50px_rgba(0,0,0,0.5)]"
        />
        <h1
          className="mt-8 font-display text-4xl leading-tight"
          style={{ color: APP.cream }}
        >
          Welcome to
          <br />
          Royal Bite Kitchen
        </h1>
        <p className="mt-4 max-w-xs text-sm leading-6" style={{ color: `${APP.cream}CC` }}>
          Hot meals, fresh pastries and cold drinks — ordered in a few taps
          and delivered to your door.
        </p>
      </div>

      <div className="space-y-3 px-8 pb-10">
        <button
          type="button"
          onClick={() => enter("/order")}
          className="flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-bold text-white shadow-[0_10px_30px_rgba(235,99,37,0.35)]"
          style={{ background: `linear-gradient(135deg, ${APP.orange}, #C84A12)` }}
          data-testid="welcome-start-ordering"
        >
          <Store className="h-5 w-5" />
          Start ordering
          <ArrowRight className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => enter("/order/account")}
          className="w-full rounded-2xl border-2 py-4 text-base font-bold"
          style={{ borderColor: APP.nightLine, color: APP.cream, background: "rgba(255,255,255,0.04)" }}
          data-testid="welcome-login"
        >
          Login / Sign up
        </button>
        <button
          type="button"
          onClick={() => enter("/login")}
          className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs font-semibold"
          style={{ color: `${APP.cream}80` }}
          data-testid="welcome-staff-login"
        >
          <ChefHat className="h-3.5 w-3.5" />
          Staff? Tap here to sign in
        </button>
      </div>
    </div>
  );
}
