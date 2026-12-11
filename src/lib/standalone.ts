/**
 * Detects "installed app" mode: PWA launched from the home screen or the
 * Android APK (TWA). The website in a normal browser tab returns false,
 * so browser visitors never see the app-only splash / welcome screens.
 */
export function isStandaloneApp(): boolean {
  if (typeof window === "undefined") return false;
  const displayMode =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    window.matchMedia?.("(display-mode: fullscreen)").matches === true;
  const iosStandalone = (navigator as { standalone?: boolean }).standalone === true;
  const androidTwa = document.referrer.startsWith("android-app://");
  return displayMode || iosStandalone || androidTwa;
}
