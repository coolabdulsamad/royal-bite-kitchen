import { useState } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  LogOut,
  MapPin,
  Trash2,
  User,
  UserRound,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { signOutCustomer, useCustomer } from "./customer";
import { APP } from "./shopTheme";

export const REORDER_NOTE_KEY = "rbk_shop_reorder_note";

/**
 * Customer account — phone + OTP sign-in, then a self-service profile and
 * the saved-address book. Order history lives on the Orders tab.
 */
export default function AccountPage() {
  const [customer] = useCustomer();

  return (
    <AppShell title={customer ? "Account" : "Sign in"}>
      <div className="mx-auto max-w-6xl px-5 pt-6 md:px-8" data-testid="account-page">
        {customer ? <AccountDashboard /> : <OtpSignIn />}
      </div>
    </AppShell>
  );
}

// ──────────────────────────── OTP sign-in ────────────────────────────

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
    <div className="mx-auto max-w-md" data-testid="otp-signin">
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
        <h1 className="mt-3 font-display text-2xl">Sign in with your phone</h1>
        <p className="mt-2 text-xs leading-relaxed opacity-80">
          See your order history, reorder in one tap and keep a saved address
          book. We'll text you a 6-digit code — no password needed.
        </p>
      </div>

      {step === "phone" ? (
        <div className="mt-6">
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
        <div className="mt-6">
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

// ──────────────────────────── Signed-in dashboard ────────────────────────────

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

  const updateProfile = trpc.webshop.updateMyProfile.useMutation({
    onSuccess: (res) => {
      if (customer) saveSession({ ...customer, name: res.name || customer.name });
      setEditing(false);
      setNotice("Profile saved.");
      void account.refetch();
    },
    onError: (err) => setError(err.message),
  });

  const utils = trpc.useUtils();
  const addressesQ = trpc.webshop.myAddresses.useQuery(undefined, { retry: false });
  const deleteAddress = trpc.webshop.deleteAddress.useMutation({
    onSuccess: () => {
      void utils.webshop.myAddresses.invalidate();
      setNotice("Address removed.");
    },
    onError: (err) => setError(err.message),
  });
  const addresses = addressesQ.data ?? [];

  return (
    <div className="lg:grid lg:grid-cols-2 lg:gap-6" data-testid="account-dashboard">
      <div>
      {/* Profile card */}
      <section
        className="overflow-hidden rounded-2xl bg-white shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
        data-testid="account-profile"
      >
        <div
          className="flex items-center justify-between px-4 py-3.5"
          style={{ background: APP.night, color: APP.cream }}
        >
          <p className="flex items-center gap-2 text-sm font-bold">
            <User className="h-4 w-4" style={{ color: APP.gold }} />
            {account.data?.name ?? customer?.name}
          </p>
          <button
            type="button"
            onClick={() => signOutCustomer()}
            className="flex items-center gap-1.5 text-[11px] font-semibold opacity-80"
            data-testid="sign-out"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
        <div className="px-4 py-4">
          <p className="text-sm" style={{ color: APP.inkSoft }} data-testid="account-phone">
            {account.data?.phone ?? customer?.phone}
            {account.data ? ` · ${account.data.orderCount} order${account.data.orderCount === 1 ? "" : "s"}` : ""}
          </p>
          {!editing ? (
            <button
              type="button"
              onClick={() => {
                setEditing(true);
                setName(account.data?.name ?? customer?.name ?? "");
                setEmail(account.data?.email ?? "");
                setAddress(account.data?.address ?? "");
                setCity(account.data?.city ?? "");
              }}
              className="mt-3 text-xs font-bold"
              style={{ color: APP.purple }}
              data-testid="edit-profile"
            >
              Edit profile
            </button>
          ) : (
            <div className="mt-4 space-y-3" data-testid="profile-form">
              {(
                [
                  ["Name", name, setName, "profile-name"],
                  ["Email (optional)", email, setEmail, "profile-email"],
                  ["Address (optional)", address, setAddress, "profile-address"],
                  ["City (optional)", city, setCity, "profile-city"],
                ] as const
              ).map(([label, value, setter, testid]) => (
                <div key={testid}>
                  <label className="text-[11px] uppercase tracking-[0.15em]" style={{ color: APP.inkSoft }}>
                    {label}
                  </label>
                  <input
                    value={value}
                    onChange={(e) => setter(e.target.value)}
                    className="mt-1 w-full rounded-lg px-3 py-2.5 text-sm outline-none"
                    style={{ background: APP.cream }}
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
                  style={{ background: APP.purple }}
                  data-testid="save-profile"
                >
                  {updateProfile.isPending ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2.5 text-xs font-semibold"
                  style={{ color: APP.inkSoft }}
                  data-testid="cancel-profile"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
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

      {/* Shortcut to order history */}
      <Link
        to="/order/orders"
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold text-white shadow-lg"
        style={{ background: APP.purple }}
        data-testid="account-orders-link"
      >
        View my orders
      </Link>
      </div>

      {/* Saved delivery addresses */}
      <section className="mt-5 lg:mt-0" data-testid="account-addresses">
        <div
          className="overflow-hidden rounded-2xl bg-white shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
        >
          <p
            className="flex items-center gap-2 px-4 py-3.5 text-sm font-bold"
            style={{ background: APP.night, color: APP.cream }}
          >
            <MapPin className="h-4 w-4" style={{ color: APP.gold }} />
            Saved addresses
          </p>
          {addressesQ.data && addresses.length === 0 && (
            <p className="px-4 py-4 text-xs" style={{ color: APP.inkSoft }} data-testid="addresses-empty">
              No saved addresses yet — tick "Save this address" at checkout to
              add your first one.
            </p>
          )}
          <div className="divide-y" style={{ borderColor: APP.cream }}>
            {addresses.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-3 px-4 py-3" data-testid={`address-row-${a.id}`}>
                <div className="min-w-0">
                  <p className="text-sm font-bold" style={{ color: APP.night }}>{a.label}</p>
                  <p className="mt-0.5 break-words text-xs" style={{ color: APP.inkSoft }}>
                    {a.address}
                    {a.area ? ` · ${a.area}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteAddress.mutate({ addressId: a.id })}
                  disabled={deleteAddress.isPending}
                  aria-label={`Delete ${a.label}`}
                  className="mt-0.5 shrink-0 disabled:opacity-40"
                  style={{ color: APP.inkSoft }}
                  data-testid={`address-delete-${a.id}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          {addresses.length > 0 && (
            <p className="px-4 pb-3 pt-1 text-[11px]" style={{ color: APP.inkSoft }}>
              Old orders keep their address — deleting only removes it from this list.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
