import { useMemo } from "react";
import { Link } from "react-router";
import { ArrowLeft, ChefHat, Download, Globe, Plus, Share, Smartphone } from "lucide-react";
import { APP } from "@/pages/order/shopTheme";

/** Direct APK downloads (GitHub release assets — visitors never see GitHub). */
const ANDROID_APK_URL =
  "https://github.com/coolabdulsamad/royal-bite-kitchen/releases/download/app-v1.0.0/royal-bite-kitchen.apk";
const POS_APK_URL =
  "https://github.com/coolabdulsamad/royal-bite-kitchen/releases/download/app-v1.0.0/royal-bite-pos.apk";

type Platform = "android" | "ios" | "other";

function detectPlatform(): Platform {
  const ua = navigator.userAgent.toLowerCase();
  if (/android/.test(ua)) return "android";
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  return "other";
}

/**
 * Public "Get the app" page — QR codes and in-app banners land here.
 * Android: direct APK download button. iOS: Add-to-Home-Screen guide
 * (Apple does not allow installing apps from a file download).
 */
export default function GetAppPage() {
  const platform = useMemo(detectPlatform, []);

  return (
    <div
      className="min-h-screen"
      style={{
        background: `radial-gradient(120% 120% at 50% 0%, ${APP.nightSoft} 0%, ${APP.night} 55%, #0D0620 100%)`,
        color: APP.cream,
      }}
      data-testid="get-app-page"
    >
      <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col px-6 py-6">
        <Link
          to="/order"
          className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold opacity-70 hover:opacity-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to menu
        </Link>

        <div className="mt-10 flex flex-col items-center text-center">
          <img
            src="/logo.jpeg"
            alt="Royal Bite Kitchen"
            className="h-24 w-24 rounded-3xl object-cover shadow-[0_18px_50px_rgba(0,0,0,0.5)]"
          />
          <h1 className="mt-6 font-display text-3xl leading-tight">
            Get the Royal Bite app
          </h1>
          <p className="mt-3 max-w-xs text-sm leading-6 opacity-80">
            Faster ordering, order tracking with live rider countdown, and
            app-only offers — right from your home screen.
          </p>
        </div>

        <div className="mt-10 space-y-4">
          {(platform === "android" || platform === "other") && (
            <div
              className="rounded-2xl p-5"
              style={{ background: "rgba(255,255,255,0.05)", border: `1px solid ${APP.nightLine}` }}
              data-testid="get-app-android"
            >
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5" style={{ color: APP.gold }} />
                <h2 className="font-bold">Android</h2>
              </div>
              <p className="mt-2 text-xs leading-5 opacity-75">
                1. Tap download · 2. Open the downloaded file · 3. Allow
                &ldquo;install from this source&rdquo; when asked.
              </p>
              <a
                href={ANDROID_APK_URL}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white"
                style={{ background: `linear-gradient(135deg, ${APP.orange}, #C84A12)` }}
                data-testid="get-app-download-android"
              >
                <Download className="h-4 w-4" />
                Download for Android
              </a>
            </div>
          )}

          {(platform === "ios" || platform === "other") && (
            <div
              className="rounded-2xl p-5"
              style={{ background: "rgba(255,255,255,0.05)", border: `1px solid ${APP.nightLine}` }}
              data-testid="get-app-ios"
            >
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5" style={{ color: APP.gold }} />
                <h2 className="font-bold">iPhone / iPad</h2>
              </div>
              <p className="mt-2 text-xs leading-5 opacity-75">
                Apple installs apps only through the App Store (ours is coming).
                Until then, install the free web app — same full-screen
                experience:
              </p>
              <ol className="mt-3 space-y-2 text-xs leading-5 opacity-90">
                <li className="flex items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold" style={{ background: APP.purpleBright }}>1</span>
                  Open <span className="font-bold">royalbiteskitchen.com</span> in Safari
                </li>
                <li className="flex items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold" style={{ background: APP.purpleBright }}>2</span>
                  Tap the <Share className="inline h-3.5 w-3.5" /> Share button
                </li>
                <li className="flex items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold" style={{ background: APP.purpleBright }}>3</span>
                  Tap <span className="font-bold">Add to Home Screen</span> <Plus className="inline h-3.5 w-3.5" />
                </li>
              </ol>
            </div>
          )}

          <Link
            to="/order"
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 py-3.5 text-sm font-bold"
            style={{ borderColor: APP.nightLine, background: "rgba(255,255,255,0.04)" }}
            data-testid="get-app-web"
          >
            <Globe className="h-4 w-4" />
            Continue in the browser instead
          </Link>
        </div>

        {/* Staff corner — POS app for restaurant devices */}
        <div className="mt-auto pt-10 text-center">
          <a
            href={POS_APK_URL}
            className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-50 hover:opacity-90"
            data-testid="get-app-download-pos"
          >
            <ChefHat className="h-3.5 w-3.5" />
            Staff? Download the POS app
          </a>
        </div>
      </div>
    </div>
  );
}
