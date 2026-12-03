import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  Bell,
  CreditCard,
  Heart,
  HelpCircle,
  Loader2,
  LogOut,
  MapPin,
  Pencil,
  ReceiptText,
  ShieldCheck,
  TicketPercent,
  User,
  UserRound,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { signOutCustomer, useCustomer } from "./customer";
import { APP } from "./shopTheme";

export const REORDER_NOTE_KEY = "rbk_shop_reorder_note";

/** Minimal Google Identity Services surface we use. */
declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (opts: {
            client_id: string;
            callback: (resp: { credential: string }) => void;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: { theme?: string; size?: string; width?: number; text?: string },
          ) => void;
        };
      };
    };
  }
}

let gisPromise: Promise<boolean> | null = null;
/** Load the GIS script once; resolves false when it can't load (offline). */
function loadGis(): Promise<boolean> {
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve) => {
    if (window.google?.accounts?.id) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return gisPromise;
}

/**
 * Customer account — the PurpleFoods-style hub: three sign-in methods
 * (Google, email + password, phone OTP), then a profile card and shortcut
 * grid to addresses, favorites, transactions, notifications, promos, help.
 */
export default function AccountPage() {
  const [customer] = useCustomer();

  return (
    <AppShell title={customer ? "Account" : "Sign in"}>
      <div className="mx-auto max-w-[1440px] px-5 pt-6 md:px-8" data-testid="account-page">
        {customer ? <AccountDashboard /> : <SignInHub />}
      </div>
    </AppShell>
  );
}

// ──────────────────────────── Sign-in hub ────────────────────────────

type AuthTab = "otp" | "password";

function SignInHub() {
  const [tab, setTab] = useState<AuthTab>("otp");
  const catalog = trpc.webshop.catalog.useQuery(undefined, { staleTime: 60_000 });
  const googleClientId = catalog.data?.auth.googleClientId ?? "";

  return (
    <div className="mx-auto max-w-md" data-testid="signin-hub">
      <div
        className="rounded-2xl p-5 text-center"
        style={{ background: APP.nightSoft, color: APP.cream }}
      >
        <span
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
          style={{ background: APP.orange, color: "#fff" }}
        >
          <UserRound className="h-7 w-7" />
        </span>
        <h1 className="mt-3 font-display text-2xl">Welcome back</h1>
        <p className="mt-2 text-xs leading-relaxed opacity-80">
          Sign in to save addresses, track every order live, reorder in one tap
          and keep your favorites close.
        </p>
      </div>

      {/* Google first — the one-tap path */}
      <div className="mt-5">
        <GoogleSignIn clientId={googleClientId} />
      </div>

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1" style={{ background: APP.nightLine, opacity: 0.35 }} />
        <span className="text-[10px] font-bold uppercase tracking-[0.25em]" style={{ color: APP.inkSoft }}>
          or
        </span>
        <span className="h-px flex-1" style={{ background: APP.nightLine, opacity: 0.35 }} />
      </div>

      {/* Method tabs */}
      <div
        className="flex rounded-full p-1"
        style={{ background: "#fff", boxShadow: "0 2px 10px rgba(36,16,51,0.05)" }}
        data-testid="auth-tabs"
      >
        {(
          [
            ["otp", "Phone OTP"],
            ["password", "Email & password"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className="flex-1 rounded-full py-2.5 text-xs font-bold transition-colors"
            style={{
              background: tab === key ? APP.night : "transparent",
              color: tab === key ? "#fff" : APP.inkSoft,
            }}
            data-testid={`auth-tab-${key}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5">{tab === "otp" ? <OtpSignIn /> : <PasswordSignIn />}</div>

      <p className="mt-6 flex items-center justify-center gap-1.5 text-[10px]" style={{ color: APP.inkSoft }}>
        <ShieldCheck className="h-3.5 w-3.5" />
        Your details are only used for your orders — never shared.
      </p>
    </div>
  );
}

// ──────────────────────────── Google sign-in ────────────────────────────

function GoogleSignIn({ clientId }: { clientId: string }) {
  const [, saveSession] = useCustomer();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [gisFailed, setGisFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // needsPhone follow-up: keep the idToken and prefill the name.
  const [pending, setPending] = useState<{ idToken: string; name: string; email: string } | null>(null);
  const [phone, setPhone] = useState("");

  const linkGooglePhone = trpc.webshop.linkGooglePhone.useMutation({
    onSuccess: (res) => {
      saveSession({
        token: res.token,
        id: res.customer.id,
        name: res.customer.name,
        phone: res.customer.phone,
      });
    },
    onError: (err) => setError(err.message),
  });

  const signInGoogle = trpc.webshop.signInGoogle.useMutation({
    onSuccess: (res) => {
      setBusy(false);
      if (res.needsPhone) {
        // The credential itself is already stashed in idTokenRef.
        setPending({ idToken: "", name: res.googleName, email: res.googleEmail });
        return;
      }
      saveSession({
        token: res.token,
        id: res.customer.id,
        name: res.customer.name,
        phone: res.customer.phone,
      });
    },
    onError: (err) => {
      setBusy(false);
      setError(err.message);
    },
  });

  // Keep the latest idToken for the needsPhone follow-up — the mutation
  // response doesn't echo secrets, so the credential is stashed on demand.
  const idTokenRef = useRef("");

  useEffect(() => {
    if (!clientId || !buttonRef.current) return;
    let cancelled = false;
    void loadGis().then((ok) => {
      if (cancelled) return;
      if (!ok || !window.google?.accounts?.id || !buttonRef.current) {
        setGisFailed(true);
        return;
      }
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (resp) => {
          if (!resp.credential) return;
          setError("");
          setBusy(true);
          idTokenRef.current = resp.credential;
          signInGoogle.mutate({ idToken: resp.credential });
        },
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline",
        size: "large",
        width: Math.min(buttonRef.current.offsetWidth || 320, 360),
        text: "continue_with",
      });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  /* Not configured yet — honest placeholder instead of a dead button. */
  if (!clientId) {
    return (
      <button
        type="button"
        disabled
        className="flex w-full items-center justify-center gap-2.5 rounded-full bg-white py-3.5 text-sm font-bold opacity-60"
        style={{ color: APP.ink, boxShadow: "0 2px 10px rgba(36,16,51,0.05)" }}
        data-testid="google-signin-disabled"
        title="Google sign-in is switched on at launch"
      >
        <GoogleMark />
        Continue with Google
        <span className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em]" style={{ background: APP.cream, color: APP.inkSoft }}>
          at launch
        </span>
      </button>
    );
  }

  if (pending) {
    const phoneDigits = phone.replace(/\D/g, "");
    return (
      <div
        className="rounded-2xl bg-white p-5"
        style={{ boxShadow: "0 2px 10px rgba(36,16,51,0.06)" }}
        data-testid="google-needs-phone"
      >
        <p className="text-sm font-bold" style={{ color: APP.night }}>
          One last thing, {pending.name.split(" ")[0]}
        </p>
        <p className="mt-1 text-xs leading-relaxed" style={{ color: APP.inkSoft }}>
          Signed in as <span className="font-bold">{pending.email}</span>. Add your
          phone number so the kitchen can reach you about orders.
        </p>
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="0803 123 4567"
          inputMode="tel"
          autoComplete="tel"
          className="mt-3 w-full rounded-xl px-4 py-3 text-sm outline-none placeholder:opacity-40"
          style={{ background: APP.cream }}
          data-testid="google-phone"
        />
        <button
          type="button"
          disabled={phoneDigits.length < 7 || linkGooglePhone.isPending}
          onClick={() =>
            linkGooglePhone.mutate({
              idToken: idTokenRef.current,
              phone,
              name: pending.name,
            })
          }
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold text-white transition-opacity disabled:opacity-40"
          style={{ background: APP.purple }}
          data-testid="google-phone-submit"
        >
          {linkGooglePhone.isPending ? "Linking…" : "Finish sign-in"}
          <ArrowRight className="h-4 w-4" />
        </button>
        {error && (
          <p className="mt-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-white" style={{ background: APP.orange }} data-testid="google-error">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div data-testid="google-signin">
      {gisFailed ? (
        <p className="rounded-xl px-3 py-2.5 text-center text-xs font-semibold" style={{ background: APP.cream, color: APP.inkSoft }} data-testid="google-unavailable">
          Google sign-in couldn't load — use your phone number or email below.
        </p>
      ) : (
        <div className="flex min-h-[44px] items-center justify-center" ref={buttonRef}>
          {busy && <Loader2 className="h-5 w-5 animate-spin" style={{ color: APP.purple }} />}
        </div>
      )}
      {error && (
        <p className="mt-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-white" style={{ background: APP.orange }} data-testid="google-error">
          {error}
        </p>
      )}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C5.672 5.163 7.656 3.58 9 3.58Z"
      />
    </svg>
  );
}

// ──────────────────────────── Email + password ────────────────────────────

function PasswordSignIn() {
  const [, saveSession] = useCustomer();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function onSuccess(res: { token: string; customer: { id: number; name: string; phone: string } }) {
    saveSession({
      token: res.token,
      id: res.customer.id,
      name: res.customer.name,
      phone: res.customer.phone,
    });
  }

  const signIn = trpc.webshop.signInPassword.useMutation({
    onSuccess,
    onError: (err) => setError(err.message),
  });
  const signUp = trpc.webshop.signUpPassword.useMutation({
    onSuccess,
    onError: (err) => setError(err.message),
  });
  const pending = signIn.isPending || signUp.isPending;

  const emailValid = /.+@.+\..+/.test(email.trim());
  const signUpValid =
    name.trim().length >= 2 &&
    phone.replace(/\D/g, "").length >= 7 &&
    (email.trim() === "" || emailValid) &&
    password.length >= 6;
  const signInValid = identifier.trim().length >= 3 && password.length >= 1;

  function submit() {
    setError("");
    if (mode === "signin") {
      signIn.mutate({ identifier: identifier.trim(), password });
    } else {
      signUp.mutate({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        password,
      });
    }
  }

  return (
    <div data-testid="password-signin">
      {mode === "signup" && (
        <>
          <Field label="Full name" testid="pw-name" value={name} onChange={setName} placeholder="Amina Bello" />
          <Field label="Phone number" testid="pw-phone" value={phone} onChange={setPhone} placeholder="0803 123 4567" type="tel" />
          <Field label="Email (optional)" testid="pw-email" value={email} onChange={setEmail} placeholder="you@example.com" type="email" />
        </>
      )}
      {mode === "signin" && (
        <Field
          label="Email or phone"
          testid="pw-identifier"
          value={identifier}
          onChange={setIdentifier}
          placeholder="you@example.com or 0803 123 4567"
        />
      )}
      <Field
        label={mode === "signin" ? "Password" : "Choose a password (6+ characters)"}
        testid="pw-password"
        value={password}
        onChange={setPassword}
        placeholder="••••••••"
        type="password"
      />

      {error && (
        <p className="mt-4 rounded-xl px-3 py-2.5 text-sm font-semibold text-white" style={{ background: APP.orange }} data-testid="pw-error">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={pending || (mode === "signin" ? !signInValid : !signUpValid)}
        onClick={submit}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-full py-4 text-sm font-bold uppercase tracking-[0.18em] text-white shadow-lg transition-opacity disabled:opacity-40"
        style={{ background: APP.purple }}
        data-testid="pw-submit"
      >
        {pending ? "One moment…" : mode === "signin" ? "Sign in" : "Create my account"}
        <ArrowRight className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={() => {
          setMode(mode === "signin" ? "signup" : "signin");
          setError("");
        }}
        className="mt-3 w-full text-center text-xs font-semibold"
        style={{ color: APP.inkSoft }}
        data-testid="pw-switch"
      >
        {mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  testid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  type?: string;
  testid: string;
}) {
  return (
    <div className="mt-3 first:mt-0">
      <label className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
        {label}
      </label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        type={type}
        autoComplete={type === "password" ? "current-password" : type === "tel" ? "tel" : type === "email" ? "email" : "name"}
        className="mt-2 w-full rounded-xl bg-white px-4 py-3.5 text-sm outline-none placeholder:opacity-40"
        style={{ border: `1px solid ${APP.cream}`, boxShadow: "0 2px 10px rgba(36,16,51,0.05)" }}
        data-testid={testid}
      />
    </div>
  );
}

// ──────────────────────────── Phone OTP sign-in ────────────────────────────

function OtpSignIn() {
  const [, saveSession] = useCustomer();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [devCode, setDevCode] = useState("");
  const [error, setError] = useState("");

  const requestOtp = trpc.webshop.requestOtp.useMutation({
    onSuccess: (res) => {
      setError("");
      setStep("code");
      if (res.provider === "dev" && res.devCode) setDevCode(res.devCode);
    },
    onError: (err) => setError(err.message),
  });
  const verifyOtp = trpc.webshop.verifyOtp.useMutation({
    onSuccess: (res) => {
      saveSession({
        token: res.token,
        id: res.customer.id,
        name: res.customer.name,
        phone: res.customer.phone,
      });
    },
    onError: (err) => setError(err.message),
  });

  const phoneDigits = phone.replace(/\D/g, "");
  const phoneValid = phoneDigits.length >= 7 && phoneDigits.length <= 15;
  const codeValid = /^\d{6}$/.test(code.trim());

  return (
    <div data-testid="otp-signin">
      {step === "phone" ? (
        <div>
          <label htmlFor="otp-phone" className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
            Phone number
          </label>
          <input
            id="otp-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0803 123 4567"
            inputMode="tel"
            autoComplete="tel"
            className="mt-2 w-full rounded-xl bg-white px-4 py-3.5 text-base outline-none placeholder:opacity-40"
            style={{ border: `1px solid ${APP.cream}`, boxShadow: "0 2px 10px rgba(36,16,51,0.05)" }}
            data-testid="otp-phone"
          />
          <button
            type="button"
            disabled={!phoneValid || requestOtp.isPending}
            onClick={() => requestOtp.mutate({ phone })}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full py-4 text-sm font-bold uppercase tracking-[0.18em] text-white shadow-lg transition-opacity disabled:opacity-40"
            style={{ background: APP.purple }}
            data-testid="otp-request"
          >
            {requestOtp.isPending ? "Sending code…" : "Send my code"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div>
          <label htmlFor="otp-code" className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
            6-digit code · sent to {phone}
          </label>
          <input
            id="otp-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="••••••"
            inputMode="numeric"
            autoComplete="one-time-code"
            className="mt-2 w-full rounded-xl bg-white px-4 py-3.5 text-center text-2xl font-bold tracking-[0.5em] outline-none placeholder:opacity-30"
            style={{ border: `1px solid ${APP.cream}`, boxShadow: "0 2px 10px rgba(36,16,51,0.05)" }}
            data-testid="otp-code"
          />
          {devCode && (
            <p className="mt-2 rounded-xl px-3 py-2 text-xs font-semibold text-white" style={{ background: APP.orange }} data-testid="otp-devcode">
              Dev mode — no SMS provider configured. Your code is {devCode}.
            </p>
          )}
          <div className="mt-4">
            <label htmlFor="otp-name" className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: APP.inkSoft }}>
              Your name (first visit only)
            </label>
            <input
              id="otp-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="What should we call you?"
              className="mt-2 w-full rounded-xl bg-white px-4 py-3 text-sm outline-none placeholder:opacity-40"
              style={{ border: `1px solid ${APP.cream}`, boxShadow: "0 2px 10px rgba(36,16,51,0.05)" }}
              data-testid="otp-name"
            />
          </div>
          <button
            type="button"
            disabled={!codeValid || verifyOtp.isPending}
            onClick={() =>
              verifyOtp.mutate({ phone, code: code.trim(), name: name.trim() || undefined })
            }
            className="mt-5 w-full rounded-full py-4 text-sm font-bold uppercase tracking-[0.18em] text-white shadow-lg transition-opacity disabled:opacity-40"
            style={{ background: APP.purple }}
            data-testid="otp-verify"
          >
            {verifyOtp.isPending ? "Checking…" : "Sign in"}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep("phone");
              setCode("");
              setError("");
              setDevCode("");
            }}
            className="mt-3 w-full text-center text-xs font-semibold"
            style={{ color: APP.inkSoft }}
            data-testid="otp-change-phone"
          >
            Use a different number
          </button>
        </div>
      )}

      {error && (
        <p className="mt-5 rounded-xl px-3 py-2.5 text-sm font-semibold text-white" style={{ background: APP.orange }} data-testid="otp-error">
          {error}
        </p>
      )}
    </div>
  );
}


// ──────────────────────────── Signed-in hub ────────────────────────────

const HUB_LINKS = [
  {
    to: "/order/addresses",
    icon: MapPin,
    title: "Saved addresses",
    sub: "Home, work — one tap at checkout",
    testid: "hub-addresses",
  },
  {
    to: "/order/favorites",
    icon: Heart,
    title: "Favorites",
    sub: "The dishes you hearted",
    testid: "hub-favorites",
  },
  {
    to: "/order/transactions",
    icon: ReceiptText,
    title: "Transactions",
    sub: "Every payment, one list",
    testid: "hub-transactions",
  },
  {
    to: "/order/orders",
    icon: ReceiptText,
    title: "My orders",
    sub: "Track, reorder, repeat",
    testid: "account-orders-link",
  },
  {
    to: "/order/notifications",
    icon: Bell,
    title: "Notifications",
    sub: "Kitchen updates as they happen",
    testid: "hub-notifications",
  },
  {
    to: "/order/promos",
    icon: TicketPercent,
    title: "Promos & referrals",
    sub: "Deals and sharing",
    testid: "hub-promos",
  },
  {
    to: "/order/support",
    icon: HelpCircle,
    title: "Help & support",
    sub: "Call, chat, FAQs",
    testid: "hub-support",
  },
] as const;

function AccountDashboard() {
  const [customer, saveSession] = useCustomer();
  const account = trpc.webshop.myAccount.useQuery(undefined, { retry: false });

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(customer?.name ?? "");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [cardsInfo, setCardsInfo] = useState(false);

  const updateProfile = trpc.webshop.updateMyProfile.useMutation({
    onSuccess: (res) => {
      if (customer) saveSession({ ...customer, name: res.name || customer.name });
      setEditing(false);
      setNotice("Profile saved.");
      void account.refetch();
    },
    onError: (err) => setError(err.message),
  });

  const displayName = account.data?.name ?? customer?.name ?? "";
  const displayPhone = account.data?.phone ?? customer?.phone ?? "";

  return (
    <div data-testid="account-dashboard">
      {/* Profile hero */}
      <section
        className="overflow-hidden rounded-2xl"
        style={{ background: APP.night, color: APP.cream }}
        data-testid="account-profile"
      >
        <div className="flex items-center gap-4 px-5 py-5">
          <span
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full font-display text-3xl"
            style={{ background: APP.purple, color: "#fff" }}
          >
            {displayName.charAt(0).toUpperCase() || <User className="h-7 w-7" />}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-2xl">{displayName}</h1>
            <p className="truncate text-xs opacity-80" data-testid="account-phone">
              {displayPhone}
              {account.data ? ` · ${account.data.orderCount} order${account.data.orderCount === 1 ? "" : "s"}` : ""}
            </p>
            <p className="mt-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: APP.gold }}>
              <ShieldCheck className="h-3 w-3" />
              Signed in
              {account.data?.googleLinked ? " · Google" : ""}
              {account.data?.hasPassword ? " · Password" : ""}
            </p>
          </div>
          {!editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(true);
                setNotice("");
                setError("");
                setName(account.data?.name ?? customer?.name ?? "");
                setEmail(account.data?.email ?? "");
                setAddress(account.data?.address ?? "");
                setCity(account.data?.city ?? "");
              }}
              aria-label="Edit profile"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
              style={{ background: APP.nightSoft, border: `1px solid ${APP.nightLine}` }}
              data-testid="edit-profile"
            >
              <Pencil className="h-4 w-4" style={{ color: APP.gold }} />
            </button>
          )}
        </div>

        {editing && (
          <div className="space-y-3 px-5 pb-5" data-testid="profile-form">
            {(
              [
                ["Name", name, setName, "profile-name"],
                ["Email (optional)", email, setEmail, "profile-email"],
                ["Address (optional)", address, setAddress, "profile-address"],
                ["City (optional)", city, setCity, "profile-city"],
              ] as const
            ).map(([label, value, setter, testid]) => (
              <div key={testid}>
                <label className="text-[11px] uppercase tracking-[0.15em] opacity-70">
                  {label}
                </label>
                <input
                  value={value}
                  onChange={(e) => setter(e.target.value)}
                  className="mt-1 w-full rounded-lg px-3 py-2.5 text-sm outline-none"
                  style={{ background: APP.nightSoft, border: `1px solid ${APP.nightLine}`, color: APP.cream }}
                  data-testid={testid}
                />
              </div>
            ))}
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={name.trim().length < 2 || updateProfile.isPending}
                onClick={() =>
                  updateProfile.mutate({
                    name: name.trim(),
                    email: email.trim(),
                    address: address.trim(),
                    city: city.trim(),
                  })
                }
                className="rounded-full px-5 py-2.5 text-xs font-bold text-white transition-opacity disabled:opacity-40"
                style={{ background: APP.orange }}
                data-testid="save-profile"
              >
                {updateProfile.isPending ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 py-2.5 text-xs font-semibold opacity-80"
                data-testid="cancel-profile"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {notice && (
        <p className="mt-4 text-sm font-semibold" style={{ color: APP.purple }} data-testid="account-notice">
          {notice}
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-xl px-3 py-2.5 text-sm font-semibold text-white" style={{ background: APP.orange }} data-testid="account-error">
          {error}
        </p>
      )}

      {/* Hub grid */}
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {HUB_LINKS.map(({ to, icon: Icon, title, sub, testid }) => (
          <Link
            key={to}
            to={to}
            className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
            data-testid={testid}
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ background: APP.cream, color: APP.purple }}
            >
              <Icon className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-bold" style={{ color: APP.night }}>
              {title}
            </p>
            <p className="mt-0.5 text-[11px] leading-4" style={{ color: APP.inkSoft }}>
              {sub}
            </p>
          </Link>
        ))}

        {/* Payment cards — honest: we never store card numbers */}
        <button
          type="button"
          onClick={() => setCardsInfo(true)}
          className="rounded-2xl bg-white p-4 text-left shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
          data-testid="hub-payment-cards"
        >
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl"
            style={{ background: APP.cream, color: APP.purple }}
          >
            <CreditCard className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-bold" style={{ color: APP.night }}>
            Payment cards
          </p>
          <p className="mt-0.5 text-[11px] leading-4" style={{ color: APP.inkSoft }}>
            How paying online works
          </p>
        </button>

        {/* Sign out */}
        <button
          type="button"
          onClick={() => signOutCustomer()}
          className="rounded-2xl p-4 text-left"
          style={{ background: APP.night, color: APP.cream }}
          data-testid="sign-out"
        >
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl"
            style={{ background: APP.nightSoft, border: `1px solid ${APP.nightLine}`, color: APP.orange }}
          >
            <LogOut className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-bold">Sign out</p>
          <p className="mt-0.5 text-[11px] leading-4 opacity-70">See you soon</p>
        </button>
      </div>

      {/* Payment-cards explainer */}
      {cardsInfo && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
          style={{ background: "rgba(20,19,19,0.55)" }}
          onClick={() => setCardsInfo(false)}
          data-testid="cards-info"
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="flex h-11 w-11 items-center justify-center rounded-xl"
              style={{ background: APP.cream, color: APP.purple }}
            >
              <ShieldCheck className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-bold" style={{ color: APP.night }}>
              Your card details stay with Paystack
            </p>
            <p className="mt-2 text-xs leading-6" style={{ color: APP.inkSoft }}>
              For your security we never see or store your card number. When you
              pay online, you enter it on Paystack's secure page — the same
              processor Nigeria's biggest stores use. You can also pay by bank
              transfer or when your food arrives.
            </p>
            <button
              type="button"
              onClick={() => setCardsInfo(false)}
              className="mt-4 w-full rounded-full py-3 text-sm font-bold text-white"
              style={{ background: APP.night }}
              data-testid="cards-info-close"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
