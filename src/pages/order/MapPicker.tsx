import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Loader2, LocateFixed, MapPin, Search } from "lucide-react";
import { APP } from "./shopTheme";

export interface PickedLocation {
  lat: number;
  lng: number;
  address: string;
}

const ABUJA: [number, number] = [9.0765, 7.3986]; // Kuchiika, Abuja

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

interface SearchHit {
  lat: string;
  lon: string;
  display_name: string;
}

/** Forward search via Nominatim, biased to Nigeria. */
async function searchAddress(query: string): Promise<SearchHit[]> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=ng&q=${encodeURIComponent(query)}`,
      { headers: { "Accept-Language": "en" } },
    );
    if (!res.ok) return [];
    return (await res.json()) as SearchHit[];
  } catch {
    return [];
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
 * Real-map location picker — OpenStreetMap tiles, address search bar,
 * draggable pin, reverse-geocoded address, "my location". Used at checkout
 * and in the address-book editor (v49).
 */
export default function MapPicker({
  onPick,
  height = 260,
  testid = "map-picker",
  /** Editing an existing address: start the pin there instead of Kuchiika. */
  initial,
}: {
  onPick: (loc: PickedLocation) => void;
  height?: number;
  testid?: string;
  initial?: { lat: number; lng: number } | null;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [hint, setHint] = useState(
    initial ? "Drag the pin to adjust your location" : "Search or drag the pin to your exact location",
  );
  const [searchText, setSearchText] = useState("");
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);

  async function commit(lat: number, lng: number) {
    setGeocoding(true);
    const address = await reverseGeocode(lat, lng);
    setGeocoding(false);
    setHint(address || "Location pinned — add house details below");
    onPick({ lat, lng, address });
  }

  const commitRef = useRef(commit);
  commitRef.current = commit;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const start: [number, number] = initial ? [initial.lat, initial.lng] : ABUJA;
    const map = L.map(el, { zoomControl: true, maxZoom: 22 }).setView(start, initial ? 17 : 15);
    // maxNativeZoom scales the level-19 street tiles when zooming closer,
    // instead of Leaflet going blank past zoom 19 (the blank-map bug).
    const tileOpts: L.TileLayerOptions = {
      attribution: "Tiles &copy; Esri — Source: Esri, DeLorme, NAVTEQ",
      maxZoom: 22,
      maxNativeZoom: 19,
    };
    const tiles = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      tileOpts,
    ).addTo(map);
    let tileErrors = 0;
    tiles.on("tileerror", () => {
      tileErrors += 1;
      if (tileErrors === 4) {
        map.removeLayer(tiles);
        L.tileLayer(
          "https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
          tileOpts,
        ).addTo(map);
      }
    });

    const marker = L.marker(start, {
      draggable: true,
      icon: pinIcon(),
      autoPan: true,
    }).addTo(map);
    marker.on("dragend", () => {
      const p = marker.getLatLng();
      void commitRef.current(p.lat, p.lng);
    });
    map.on("click", (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      void commitRef.current(e.latlng.lat, e.latlng.lng);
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

  async function runSearch() {
    const q = searchText.trim();
    if (q.length < 3) return;
    setSearching(true);
    setHits([]);
    const results = await searchAddress(q);
    setSearching(false);
    if (results.length === 0) {
      setHint("No places found — try a street or landmark name");
      return;
    }
    setHits(results);
  }

  function chooseHit(hit: SearchHit) {
    const lat = Number(hit.lat);
    const lng = Number(hit.lon);
    setHits([]);
    setSearchText(hit.display_name);
    mapRef.current?.setView([lat, lng], 17);
    markerRef.current?.setLatLng([lat, lng]);
    setHint(hit.display_name);
    onPick({ lat, lng, address: hit.display_name });
  }

  return (
    <div data-testid={testid}>
      {/* Address search — like the PurpleFoods "Search for your address" bar */}
      <div className="relative">
        <div
          className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5"
          style={{ border: `1px solid ${APP.nightLine}` }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: APP.inkSoft }} />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void runSearch();
              }
            }}
            placeholder="Search for your street or area…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            style={{ color: APP.ink }}
            data-testid="map-search"
          />
          {searching && <Loader2 className="h-4 w-4 shrink-0 animate-spin" style={{ color: APP.inkSoft }} />}
        </div>
        {hits.length > 0 && (
          <div
            className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-2xl bg-white shadow-xl"
            style={{ border: `1px solid ${APP.nightLine}` }}
            data-testid="map-search-results"
          >
            {hits.map((h, i) => (
              <button
                key={`${h.lat}-${h.lon}-${i}`}
                type="button"
                onClick={() => chooseHit(h)}
                className="flex w-full items-start gap-2 px-4 py-2.5 text-left hover:bg-orange-50"
                data-testid={`map-search-hit-${i}`}
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: APP.orange }} />
                <span className="text-xs leading-5" style={{ color: APP.ink }}>
                  {h.display_name}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        ref={containerRef}
        className="mt-2 w-full overflow-hidden rounded-2xl"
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
          My location
        </button>
      </div>
    </div>
  );
}
