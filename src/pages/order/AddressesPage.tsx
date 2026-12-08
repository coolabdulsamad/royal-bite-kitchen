import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowLeft,
  Briefcase,
  Check,
  Home,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Star,
  Tag,
  Trash2,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import AppShell from "./AppShell";
import { useCustomer } from "./customer";
import MapPicker, { type PickedLocation } from "./MapPicker";
import { APP } from "./shopTheme";

type AddressRow = {
  id: number;
  label: string;
  address: string;
  area: string | null;
  lat: number | null;
  lng: number | null;
  notes: string | null;
  isDefault: boolean;
  createdAt: string;
};

const LABELS = [
  { name: "Home", icon: Home },
  { name: "Work", icon: Briefcase },
  { name: "Other", icon: Tag },
] as const;

function labelIcon(label: string) {
  const found = LABELS.find((l) => l.name.toLowerCase() === label.toLowerCase());
  return found ? found.icon : Tag;
}

/**
 * Saved addresses (v49) — the PurpleFoods-grade address book: label chips,
 * map with search + my-location, street address, area dropdown (delivery
 * zones), rider notes and a default-address toggle. Checkout preselects the
 * default address, so ordering becomes one tap.
 */
export default function AddressesPage() {
  const [customer] = useCustomer();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"list" | "edit">("list");
  const [editing, setEditing] = useState<AddressRow | null>(null);

  const utils = trpc.useUtils();
  const addressesQ = trpc.webshop.myAddresses.useQuery(undefined, {
    enabled: Boolean(customer),
    retry: false,
  });
  const addresses = (addressesQ.data ?? []) as AddressRow[];

  const deleteAddress = trpc.webshop.deleteAddress.useMutation({
    onSuccess: () => void utils.webshop.myAddresses.invalidate(),
  });
  const setDefault = trpc.webshop.setDefaultAddress.useMutation({
    onSuccess: () => void utils.webshop.myAddresses.invalidate(),
  });

  useEffect(() => {
    if (!customer) navigate("/order/account", { replace: true });
  }, [customer, navigate]);

  if (!customer) return null;

  function startAdd() {
    setEditing(null);
    setMode("edit");
  }
  function startEdit(a: AddressRow) {
    setEditing(a);
    setMode("edit");
  }
  function closeEditor(saved: boolean) {
    setMode("list");
    setEditing(null);
    if (saved) void utils.webshop.myAddresses.invalidate();
  }

  return (
    <AppShell title="Saved addresses" backTo="/order/account" backLabel="Account">
      <div className="mx-auto max-w-[1440px] px-5 pt-6 md:px-8" data-testid="addresses-page">
        {/* Page header — night band like the benchmark */}
        <div
          className="flex items-center justify-between gap-3 rounded-2xl px-5 py-4"
          style={{ background: APP.night, color: APP.cream }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{ background: APP.nightSoft, border: `1px solid ${APP.nightLine}` }}
            >
              <MapPin className="h-5 w-5" style={{ color: APP.gold }} />
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-display text-2xl">Saved addresses</h1>
              <p className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-70">
                One-tap checkout
              </p>
            </div>
          </div>
          {mode === "list" ? (
            <button
              type="button"
              onClick={startAdd}
              className="flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold"
              style={{ background: APP.orange, color: "#fff" }}
              data-testid="address-add-new"
            >
              <Plus className="h-4 w-4" />
              Add new
            </button>
          ) : (
            <button
              type="button"
              onClick={() => closeEditor(false)}
              className="flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold"
              style={{ background: APP.orange, color: "#fff" }}
              data-testid="address-cancel"
            >
              <ArrowLeft className="h-4 w-4" />
              Cancel
            </button>
          )}
        </div>

        {mode === "edit" ? (
          <AddressEditor
            key={editing?.id ?? "new"}
            editing={editing}
            onDone={closeEditor}
          />
        ) : addressesQ.isLoading ? (
          <div className="mt-10 flex items-center justify-center gap-2 text-sm" style={{ color: APP.inkSoft }}>
            <Loader2 className="h-4 w-4 animate-spin" /> Loading your addresses…
          </div>
        ) : addresses.length === 0 ? (
          /* Empty state — mirrors the PurpleFoods "No saved addresses yet" card */
          <div
            className="mt-6 rounded-2xl border-2 border-dashed px-6 py-14 text-center"
            style={{ borderColor: APP.nightLine, background: "#fff" }}
            data-testid="addresses-empty"
          >
            <MapPin className="mx-auto h-8 w-8" style={{ color: APP.inkSoft }} />
            <p className="mt-3 text-sm font-bold" style={{ color: APP.night }}>
              No saved addresses yet
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed" style={{ color: APP.inkSoft }}>
              Save home and work once — checkout becomes one tap.
            </p>
            <button
              type="button"
              onClick={startAdd}
              className="mt-5 rounded-full px-6 py-3 text-sm font-bold text-white"
              style={{ background: APP.purple }}
              data-testid="address-add-first"
            >
              Add your first address
            </button>
          </div>
        ) : (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {addresses.map((a) => {
              const Icon = labelIcon(a.label);
              return (
                <div
                  key={a.id}
                  className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(36,16,51,0.06)]"
                  data-testid={`address-card-${a.id}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="flex min-w-0 items-center gap-2 text-sm font-bold" style={{ color: APP.night }}>
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{ background: APP.cream, color: APP.purple }}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="truncate">{a.label}</span>
                      {a.isDefault && (
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-white"
                          style={{ background: APP.purple }}
                          data-testid={`address-default-badge-${a.id}`}
                        >
                          Default
                        </span>
                      )}
                    </p>
                  </div>
                  <p className="mt-2 break-words text-xs leading-5" style={{ color: APP.inkSoft }}>
                    {a.address}
                  </p>
                  {a.area && (
                    <p className="mt-1 text-[11px] font-semibold" style={{ color: APP.purple }}>
                      {a.area}
                    </p>
                  )}
                  {a.notes && (
                    <p className="mt-1 text-[11px] italic" style={{ color: APP.inkSoft }}>
                      “{a.notes}”
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(a)}
                      className="flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold"
                      style={{ background: APP.cream, color: APP.ink }}
                      data-testid={`address-edit-${a.id}`}
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    {!a.isDefault && (
                      <button
                        type="button"
                        onClick={() => setDefault.mutate({ addressId: a.id })}
                        disabled={setDefault.isPending}
                        className="flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold disabled:opacity-40"
                        style={{ background: APP.cream, color: APP.ink }}
                        data-testid={`address-set-default-${a.id}`}
                      >
                        <Star className="h-3 w-3" />
                        Make default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteAddress.mutate({ addressId: a.id })}
                      disabled={deleteAddress.isPending}
                      className="ml-auto flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold disabled:opacity-40"
                      style={{ color: APP.orange }}
                      data-testid={`address-delete-${a.id}`}
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {mode === "list" && addresses.length > 0 && (
          <p className="mt-4 text-[11px]" style={{ color: APP.inkSoft }}>
            Old orders keep their address — deleting only removes it from this list.{" "}
            <Link to="/order/checkout" className="font-bold underline" style={{ color: APP.purple }}>
              Order something
            </Link>{" "}
            and your default address is preselected.
          </p>
        )}
      </div>
    </AppShell>
  );
}

// ──────────────────────────── Editor ────────────────────────────

function AddressEditor({
  editing,
  onDone,
}: {
  editing: AddressRow | null;
  onDone: (saved: boolean) => void;
}) {
  const catalog = trpc.webshop.catalog.useQuery(undefined, { staleTime: 60_000 });
  const zones = catalog.data?.delivery.zones ?? [];

  const editingIsCustom = Boolean(
    editing && !LABELS.some((l) => l.name === editing.label),
  );
  const [label, setLabel] = useState(editing?.label ?? "Home");
  const [customLabel, setCustomLabel] = useState(
    editingIsCustom ? editing?.label ?? "" : "",
  );
  const [customOn, setCustomOn] = useState(editingIsCustom);
  const [address, setAddress] = useState(editing?.address ?? "");
  const [area, setArea] = useState(editing?.area ?? "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [isDefault, setIsDefault] = useState(editing?.isDefault ?? false);
  const [pin, setPin] = useState<PickedLocation | null>(
    editing?.lat != null && editing?.lng != null
      ? { lat: editing.lat, lng: editing.lng, address: editing.address }
      : null,
  );
  const [error, setError] = useState("");

  const saveAddress = trpc.webshop.saveAddress.useMutation({
    onSuccess: () => onDone(true),
    onError: (err) => setError(err.message),
  });
  const updateAddress = trpc.webshop.updateAddress.useMutation({
    onSuccess: () => onDone(true),
    onError: (err) => setError(err.message),
  });
  const pending = saveAddress.isPending || updateAddress.isPending;

  const addressValid = address.trim().length >= 10;

  function onMapPick(loc: PickedLocation) {
    setPin(loc);
    if (loc.address) setAddress(loc.address);
  }

  function submit() {
    setError("");
    if (!addressValid) {
      setError("Please give a fuller street address so the rider can find you.");
      return;
    }
    const finalLabel = customOn
      ? customLabel.trim() || "Other"
      : label.trim() || "Home";
    const body = {
      label: finalLabel,
      address: address.trim(),
      area: area || undefined,
      lat: pin?.lat,
      lng: pin?.lng,
      notes: notes.trim() || undefined,
      isDefault,
    };
    if (editing) {
      updateAddress.mutate({ addressId: editing.id, ...body });
    } else {
      saveAddress.mutate(body);
    }
  }

  return (
    <div
      className="mx-auto mt-6 max-w-2xl rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgba(36,16,51,0.06)] md:p-6"
      data-testid="address-editor"
    >
      {/* Label chips — Home / Work / Other */}
      <div className="flex flex-wrap gap-2" data-testid="address-label-chips">
        {LABELS.map(({ name, icon: Icon }) => {
          const active = name === "Other" ? customOn : !customOn && label === name;
          return (
            <button
              key={name}
              type="button"
              onClick={() => {
                if (name === "Other") {
                  setCustomOn(true);
                } else {
                  setCustomOn(false);
                  setLabel(name);
                }
              }}
              className="flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
              style={{
                background: active ? APP.night : APP.cream,
                color: active ? "#fff" : APP.ink,
              }}
              data-testid={`address-label-${name.toLowerCase()}`}
            >
              <Icon className="h-3.5 w-3.5" />
              {name}
            </button>
          );
        })}
      </div>
      {customOn && (
        <input
          value={customLabel}
          onChange={(e) => setCustomLabel(e.target.value.slice(0, 40))}
          placeholder="Name it — e.g. Mum's place"
          className="mt-3 w-full rounded-xl px-4 py-3 text-sm outline-none placeholder:opacity-40"
          style={{ background: APP.cream }}
          data-testid="address-label-custom"
        />
      )}

      {/* Map with search */}
      <p className="mt-5 text-xs font-bold" style={{ color: APP.ink }}>
        Find it on the map
      </p>
      <div className="mt-2">
        <MapPicker
          onPick={onMapPick}
          initial={pin ? { lat: pin.lat, lng: pin.lng } : null}
          testid="address-map"
        />
      </div>

      {/* Street address */}
      <label className="mt-5 block text-xs font-bold" style={{ color: APP.ink }}>
        Street address
      </label>
      <textarea
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        rows={2}
        maxLength={255}
        placeholder="12B Aminu Kano Crescent"
        className="mt-2 w-full resize-none rounded-xl px-4 py-3 text-sm outline-none placeholder:opacity-40"
        style={{ background: APP.cream }}
        data-testid="address-street"
      />
      {!addressValid && address.length > 0 && (
        <p className="mt-1 text-[11px] font-semibold" style={{ color: APP.orange }}>
          A little more detail, please — house number and street help the rider.
        </p>
      )}

      {/* Area + notes side by side */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="text-xs font-bold" style={{ color: APP.ink }}>
            Area
          </label>
          <select
            value={area}
            onChange={(e) => setArea(e.target.value)}
            className="select-light mt-2 w-full rounded-xl px-4 py-3 text-sm outline-none"
            style={{ background: APP.cream, color: area ? APP.ink : APP.inkSoft }}
            data-testid="address-area"
          >
            <option value="">Pick your area…</option>
            {zones.map((z) => (
              <option key={z.id} value={z.name}>
                {z.name}
              </option>
            ))}
            {area && !zones.some((z) => z.name === area) && (
              <option value={area}>{area}</option>
            )}
          </select>
        </div>
        <div>
          <label className="text-xs font-bold" style={{ color: APP.ink }}>
            Notes <span className="font-normal" style={{ color: APP.inkSoft }}>(optional)</span>
          </label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={255}
            placeholder="Gate code, landmark…"
            className="mt-2 w-full rounded-xl px-4 py-3 text-sm outline-none placeholder:opacity-40"
            style={{ background: APP.cream }}
            data-testid="address-notes"
          />
        </div>
      </div>

      {/* Default toggle */}
      <label className="mt-4 flex items-center gap-2 text-xs font-semibold" style={{ color: APP.ink }}>
        <input
          type="checkbox"
          checked={isDefault}
          onChange={(e) => setIsDefault(e.target.checked)}
          className="h-4 w-4 accent-[#9333EA]"
          data-testid="address-default-toggle"
        />
        Make this my default address
      </label>

      {error && (
        <p
          className="mt-4 rounded-xl px-3 py-2.5 text-sm font-semibold text-white"
          style={{ background: APP.orange }}
          data-testid="address-error"
        >
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={!addressValid || pending}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-full py-4 text-sm font-bold text-white transition-opacity disabled:opacity-40"
        style={{ background: APP.night }}
        data-testid="address-save"
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Check className="h-4 w-4" />
        )}
        {editing ? "Save changes" : "Save address"}
      </button>
    </div>
  );
}
