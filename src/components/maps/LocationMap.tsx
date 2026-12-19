"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { DELHI_CENTER } from "@/lib/constants";

export type MapPinKind = "shelter" | "collectionPoint" | "pickup";

export interface MapPinItem {
  id: string;
  kind: MapPinKind;
  name: string;
  lat: number;
  lng: number;
}

export interface LocationMapProps {
  center?: { lat: number; lng: number };
  pins: MapPinItem[];
  activeId?: string | null;
  onSelectPin?: (pin: MapPinItem) => void;
  onHoverPin?: (pinId: string | null) => void;
  heightClassName?: string;
  showCenterMarker?: boolean;
  emptyOverlayText?: string;
}

const PIN_STYLES: Record<
  MapPinKind,
  { color: string; activeRing: string; label: string }
> = {
  shelter: {
    color: "#7C3AED",
    activeRing: "rgba(124, 58, 237, 0.35)",
    label: "Shelter",
  },
  collectionPoint: {
    color: "#DC2626",
    activeRing: "rgba(220, 38, 38, 0.35)",
    label: "Collection Point",
  },
  pickup: {
    color: "#0F766E",
    activeRing: "rgba(15, 118, 110, 0.35)",
    label: "Pickup",
  },
};

function isValidCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function createPinElement(kind: MapPinKind, active: boolean): HTMLDivElement {
  const style = PIN_STYLES[kind];
  const size = active ? 22 : 17;
  const wrapper = document.createElement("div");
  wrapper.style.width = `${size + 8}px`;
  wrapper.style.height = `${size + 8}px`;
  wrapper.style.display = "flex";
  wrapper.style.alignItems = "center";
  wrapper.style.justifyContent = "center";
  wrapper.style.cursor = "pointer";

  const dot = document.createElement("div");
  dot.style.width = `${size}px`;
  dot.style.height = `${size}px`;
  dot.style.borderRadius = "9999px";
  dot.style.backgroundColor = style.color;
  dot.style.border = active ? "3px solid #FFFFFF" : "2.5px solid #FFFFFF";
  dot.style.boxShadow = active
    ? `0 0 0 5px ${style.activeRing}, 0 4px 10px rgba(0,0,0,0.3)`
    : "0 2px 6px rgba(0,0,0,0.32)";
  dot.style.transition = "transform 120ms ease, box-shadow 120ms ease";

  wrapper.appendChild(dot);
  return wrapper;
}

function createCenterElement(): HTMLDivElement {
  const dot = document.createElement("div");
  dot.style.width = "14px";
  dot.style.height = "14px";
  dot.style.borderRadius = "9999px";
  dot.style.backgroundColor = "#0F3D3E";
  dot.style.border = "2.5px solid #FFFFFF";
  dot.style.boxShadow = "0 0 0 5px rgba(15, 61, 62, 0.25)";
  return dot;
}

export function LocationMap({
  center,
  pins,
  activeId = null,
  onSelectPin,
  onHoverPin,
  heightClassName = "h-72 sm:h-80",
  showCenterMarker = false,
  emptyOverlayText,
}: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerGroupRef = useRef<LayerGroup | null>(null);
  const markersRef = useRef<Map<string, Marker>>(new Map());
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const onSelectRef = useRef(onSelectPin);
  const onHoverRef = useRef(onHoverPin);
  const [mapReady, setMapReady] = useState(false);

  onSelectRef.current = onSelectPin;
  onHoverRef.current = onHoverPin;

  const validPins = useMemo(
    () => pins.filter((p) => isValidCoord(p.lat, p.lng)),
    [pins]
  );

  const boundsSignature = useMemo(() => {
    const centerKey =
      center && isValidCoord(center.lat, center.lng)
        ? `${center.lat.toFixed(4)},${center.lng.toFixed(4)}`
        : "";
    const pinsKey = validPins
      .map((p) => `${p.id}:${p.lat.toFixed(4)},${p.lng.toFixed(4)}`)
      .join("|");
    return `${centerKey}__${pinsKey}`;
  }, [center, validPins]);

  const legendKinds = useMemo(() => {
    const present = new Set<MapPinKind>(validPins.map((p) => p.kind));
    // Always display shelter & collection point legend for clarity
    present.add("shelter");
    present.add("collectionPoint");
    return Array.from(present);
  }, [validPins]);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;

      leafletRef.current = L;
      const initCenter: [number, number] =
        center && isValidCoord(center.lat, center.lng)
          ? [center.lat, center.lng]
          : [DELHI_CENTER.lat, DELHI_CENTER.lng];

      const map = L.map(containerRef.current, {
        center: initCenter,
        zoom: 12,
        scrollWheelZoom: true,
        zoomControl: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;
      setMapReady(true);

      // Ensure tiles fill container after layout settles
      window.setTimeout(() => {
        if (!cancelled) map.invalidateSize();
      }, 150);

      if (typeof ResizeObserver !== "undefined" && containerRef.current) {
        const observer = new ResizeObserver(() => {
          if (!cancelled) map.invalidateSize();
        });
        observer.observe(containerRef.current);
        resizeObserver = observer;
      }
    }

    let resizeObserver: ResizeObserver | null = null;
    void initMap();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      resizeObserver = null;
      markersRef.current.clear();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      layerGroupRef.current = null;
      setMapReady(false);
    };
    // Initialize map once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-render markers when pins or activeId change
  useEffect(() => {
    const L = leafletRef.current;
    const group = layerGroupRef.current;
    if (!mapReady || !L || !group) return;

    group.clearLayers();
    markersRef.current.clear();

    if (showCenterMarker && center && isValidCoord(center.lat, center.lng)) {
      const centerIcon = L.divIcon({
        className: "sheltersync-pin-wrapper",
        html: createCenterElement(),
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });
      const centerMarker = L.marker([center.lat, center.lng], {
        icon: centerIcon,
        zIndexOffset: -100,
      }).addTo(group);

      const tip = document.createElement("span");
      tip.textContent = "Reference location";
      centerMarker.bindTooltip(tip, {
        direction: "top",
        offset: [0, -8],
        opacity: 0.95,
        className: "sheltersync-map-tooltip",
      });
    }

    for (const pin of validPins) {
      const active = activeId === pin.id;
      const size = active ? 30 : 25;
      const icon = L.divIcon({
        className: "sheltersync-pin-wrapper",
        html: createPinElement(pin.kind, active),
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([pin.lat, pin.lng], {
        icon,
        zIndexOffset: active ? 500 : pin.kind === "collectionPoint" ? 200 : 100,
        keyboard: true,
        title: pin.name,
      }).addTo(group);

      const tip = document.createElement("span");
      tip.textContent = pin.name;
      marker.bindTooltip(tip, {
        direction: "top",
        offset: [0, -Math.round(size / 2) - 2],
        opacity: 0.98,
        className: "sheltersync-map-tooltip",
      });

      marker.on("click", () => {
        onSelectRef.current?.(pin);
      });
      marker.on("mouseover", () => {
        onHoverRef.current?.(pin.id);
      });
      marker.on("mouseout", () => {
        onHoverRef.current?.(null);
      });

      markersRef.current.set(pin.id, marker);
    }
  }, [mapReady, validPins, activeId, center, showCenterMarker]);

  // Fit bounds only when coordinates actually change
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !L || !map) return;

    const coords: Array<[number, number]> = validPins.map((p) => [p.lat, p.lng]);
    if (showCenterMarker && center && isValidCoord(center.lat, center.lng)) {
      coords.push([center.lat, center.lng]);
    }

    if (coords.length === 0) {
      const fallback: [number, number] =
        center && isValidCoord(center.lat, center.lng)
          ? [center.lat, center.lng]
          : [DELHI_CENTER.lat, DELHI_CENTER.lng];
      map.setView(fallback, 11, { animate: false });
      return;
    }

    if (coords.length === 1) {
      map.setView(coords[0], 13, { animate: false });
      return;
    }

    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds, { padding: [42, 42], maxZoom: 14, animate: false });
  }, [mapReady, boundsSignature, center, showCenterMarker, validPins]);

  return (
    <div
      className={[
        "relative isolate z-0 overflow-hidden rounded-2xl border border-[#D6CCC0] bg-[#EFE9DC]",
        heightClassName,
      ].join(" ")}
    >
      <div ref={containerRef} className="h-full w-full" />

      {emptyOverlayText && validPins.length === 0 && (
        <div className="pointer-events-none absolute inset-0 z-[450] flex items-center justify-center p-4">
          <div className="rounded-xl border border-[#D6CCC0] bg-white/95 px-4 py-2 text-xs font-semibold text-[#475569] shadow-sm">
            {emptyOverlayText}
          </div>
        </div>
      )}

      {/* Map legend */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[450] flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[#D6CCC0]/80 bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-[#1E293B] shadow-sm backdrop-blur-xs">
        {legendKinds.map((kind) => (
          <span key={kind} className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full border border-white shadow-xs"
              style={{ backgroundColor: PIN_STYLES[kind].color }}
            />
            {PIN_STYLES[kind].label}
          </span>
        ))}
        <span className="hidden sm:inline text-[#64748B]">
          · Hover for name · Click to open
        </span>
      </div>
    </div>
  );
}
