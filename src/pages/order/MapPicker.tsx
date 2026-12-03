import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Loader2, LocateFixed, MapPin } from "lucide-react";
import { APP } from "./shopTheme";

export interface PickedLocation {
  lat: number;
  lng: number;
  address: string;
}

const ABUJA: [number, number] = [9.0765, 7.3986]; // Wuse 2, Abuja

/** Reverse-geocode via Nominatim; failures are non-fatal. */
async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18`,
      { headers: { "Accept-Language": "en" } },
    );
    if (!res.ok) return "";
    const json = (await res.json()) as { display_name?: string };
    return json.display_name ?? "";
  } catch {
    return "";
  }
}

function pinIcon() {
  return L.divIcon({
    className: "rbk-pin",
    html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${APP.orange};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
  });
}

/**
 * Real-map location picker — OpenStreetMap tiles, draggable pin,
 * reverse-geocoded address, "locate me". Used at checkout for delivery.
 */
export default function MapPicker({
  onPick,
  height = 260,
  testid = "map-picker",
}: {
  onPick: (loc: PickedLocation) => void;
  height?: number;
  testid?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [hint, setHint] = useState("Drag the pin to your exact location");

  async function commit(lat: number, lng: number) {
    setGeocoding(true);
    const address = await reverseGeocode(lat, lng);
    setGeocoding(false);
    setHint(address || "Location pinned — add house details below");
    onPick({ lat, lng, address });
  }

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, { zoomControl: true }).setView(ABUJA, 15);
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      {
        attribution: "Tiles &copy; Esri — Source: Esri, DeLorme, NAVTEQ",
        maxZoom: 19,
      },
    ).addTo(map);

    const marker = L.marker(ABUJA, {
      draggable: true,
      icon: pinIcon(),
      autoPan: true,
    }).addTo(map);
    marker.on("dragend", () => {
      const p = marker.getLatLng();
      void commit(p.lat, p.lng);
    });
    map.on("click", (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      void commit(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function locateMe() {
    if (!navigator.geolocation) return;
    setHint("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        mapRef.current?.setView([latitude, longitude], 17);
        markerRef.current?.setLatLng([latitude, longitude]);
        void commit(latitude, longitude);
      },
      () => setHint("Couldn't get your GPS position — drag the pin instead"),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  return (
    <div data-testid={testid}>
      <div
        ref={containerRef}
        className="w-full overflow-hidden rounded-2xl"
        style={{ height, border: `1px solid ${APP.nightLine}` }}
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-1.5 text-xs" style={{ color: APP.inkSoft }}>
          {geocoding ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : (
            <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: APP.orange }} />
          )}
          <span className="truncate" data-testid="map-hint">
            {hint}
          </span>
        </p>
        <button
          type="button"
          onClick={locateMe}
          className="flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-white"
          style={{ background: APP.purple }}
          data-testid="map-locate-me"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          Locate me
        </button>
      </div>
    </div>
  );
}
