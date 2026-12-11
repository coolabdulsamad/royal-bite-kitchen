import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { APP } from "./shopTheme";

/** The rider's latest GPS fix, as returned by the tracking endpoint. */
export interface RiderFix {
  lat: number;
  lng: number;
  at: string | null;
}

export interface MapPoint {
  lat: number;
  lng: number;
}

const ABUJA: [number, number] = [9.0765, 7.3986]; // Kuchiika, Abuja

const ESRI_TILES =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
const ESRI_TILES_MIRROR =
  "https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";

/**
 * Street tiles with the two guards this map was missing (v61):
 *  - maxNativeZoom: the Esri street map's sharpest native level is 19, but
 *    when the rider is a few metres away the map zooms to 21+. Without this,
 *    Leaflet requests NO tiles past 19 and the map renders as a blank beige
 *    box with only the pins — exactly the bug reported. maxNativeZoom scales
 *    the level-19 tiles up instead, so streets stay visible at any zoom.
 *  - mirror fallback: if the main Esri host errors (network hiccup), swap to
 *    its services.arcgisonline.com mirror instead of leaving an empty map.
 */
function addStreetTiles(map: L.Map) {
  const opts: L.TileLayerOptions = {
    attribution: "Tiles &copy; Esri — Source: Esri, DeLorme, NAVTEQ",
    maxZoom: 22,
    maxNativeZoom: 19,
  };
  const layer = L.tileLayer(ESRI_TILES, opts).addTo(map);
  let errors = 0;
  let swapped = false;
  layer.on("tileerror", () => {
    errors += 1;
    if (!swapped && errors >= 4) {
      swapped = true;
      map.removeLayer(layer);
      L.tileLayer(ESRI_TILES_MIRROR, opts).addTo(map);
    }
  });
}

/** Moving rider dot — purple, ringed, like the big delivery apps. */
function riderIcon() {
  return L.divIcon({
    className: "rbk-rider-dot",
    html: `<div style="width:18px;height:18px;border-radius:50%;background:${APP.purple};border:4px solid #fff;box-shadow:0 0 0 7px rgba(107,45,139,0.22),0 2px 8px rgba(0,0,0,0.35);"></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

/** The customer's own pin (their saved delivery address). */
function destIcon() {
  return L.divIcon({
    className: "rbk-dest-pin",
    html: `<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${APP.orange};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
  });
}

/**
 * Live delivery map (v57) — the rider's purple dot moves as their device
 * posts GPS fixes, the orange pin marks the customer's address, and a dashed
 * line shows the leg still to ride. The parent re-renders on every poll of
 * the tracking endpoint; this component just keeps the markers in sync.
 */
export default function LiveRiderMap({
  rider,
  destination,
  height = 280,
}: {
  rider: RiderFix | null;
  destination: MapPoint | null;
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const legRef = useRef<L.Polyline | null>(null);
  const fittedRef = useRef(false);

  // Create the map once for the lifetime of the card.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;
    const start: [number, number] = destination
      ? [destination.lat, destination.lng]
      : rider
        ? [rider.lat, rider.lng]
        : ABUJA;
    const map = L.map(el, { zoomControl: true, scrollWheelZoom: false, maxZoom: 22 }).setView(start, 14);
    addStreetTiles(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      riderMarkerRef.current = null;
      destMarkerRef.current = null;
      legRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Customer's pin — fixed for the whole tracking session.
  const destKey = destination ? `${destination.lat},${destination.lng}` : "";
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !destination || destMarkerRef.current) return;
    destMarkerRef.current = L.marker([destination.lat, destination.lng], {
      icon: destIcon(),
    }).addTo(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destKey]);

  // Rider dot + dashed leg to the customer — refreshed on every poll.
  const riderKey = rider ? `${rider.lat},${rider.lng}` : "";
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !rider) return;
    const pos = L.latLng(rider.lat, rider.lng);
    if (riderMarkerRef.current) {
      riderMarkerRef.current.setLatLng(pos);
    } else {
      riderMarkerRef.current = L.marker(pos, {
        icon: riderIcon(),
        zIndexOffset: 500,
      }).addTo(map);
    }

    if (destination) {
      const destPos = L.latLng(destination.lat, destination.lng);
      if (legRef.current) {
        legRef.current.setLatLngs([pos, destPos]);
      } else {
        legRef.current = L.polyline([pos, destPos], {
          color: APP.purple,
          weight: 3,
          opacity: 0.55,
          dashArray: "6 8",
        }).addTo(map);
      }
      if (!fittedRef.current) {
        // First fix: frame both ends of the trip so the customer sees the
        // whole picture, then follow the rider as they move. maxZoom caps
        // the frame at street level — without it, a rider standing 10 m from
        // the customer zooms to ~21 and the map goes blank.
        map.fitBounds(L.latLngBounds([pos, destPos]).pad(0.4), { maxZoom: 17 });
        fittedRef.current = true;
      } else if (!map.getBounds().pad(-0.1).contains(pos)) {
        map.panTo(pos);
      }
    } else if (!fittedRef.current) {
      map.setView(pos, 16);
      fittedRef.current = true;
    } else {
      map.panTo(pos);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [riderKey]);

  return (
    <div
      ref={containerRef}
      className="w-full overflow-hidden rounded-2xl"
      style={{ height, border: `1px solid ${APP.nightLine}` }}
      data-testid="live-rider-map"
    />
  );
}
