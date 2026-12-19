"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "@/lib/amplify-client";
import { parseDomainError } from "@/lib/auth-helpers";

const MIN_INTERVAL_MS = 20_000;
const MIN_DISTANCE_METERS = 50;
const JITTER_GUARD_MS = 10_000;

function distanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export interface LiveCoords {
  live_lat: number;
  live_long: number;
}

export function useVolunteerLocationTracker() {
  const [tracking, setTracking] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastCoords, setLastCoords] = useState<LiveCoords | null>(null);
  const [lastSentAt, setLastSentAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const lastSentTimeRef = useRef<number>(0);
  const lastSentCoordsRef = useRef<LiveCoords | null>(null);
  const inFlightRef = useRef<boolean>(false);

  const clearWatch = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== "undefined" &&
      "geolocation" in navigator
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    clearWatch();
    setTracking(false);
  }, [clearWatch]);

  const sendLocation = useCallback(async (lat: number, lng: number) => {
    const nowMs = Date.now();
    const prev = lastSentCoordsRef.current;
    const elapsed = nowMs - lastSentTimeRef.current;

    if (prev) {
      const moved = distanceMeters(prev.live_lat, prev.live_long, lat, lng);
      const timeReady = elapsed >= MIN_INTERVAL_MS;
      const distReady = moved >= MIN_DISTANCE_METERS && elapsed >= JITTER_GUARD_MS;
      if (!timeReady && !distReady) return;
    }

    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSyncing(true);
    try {
      await apiClient.updateVolunteerLocation({
        live_lat: lat,
        live_long: lng,
      });
      const coords = { live_lat: lat, live_long: lng };
      lastSentCoordsRef.current = coords;
      lastSentTimeRef.current = nowMs;
      setLastCoords(coords);
      setLastSentAt(new Date(nowMs).toISOString());
      setError(null);
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      inFlightRef.current = false;
      setSyncing(false);
    }
  }, []);

  const start = useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setError("Geolocation is not supported in this browser.");
      return;
    }

    setError(null);
    clearWatch();
    setTracking(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        void sendLocation(pos.coords.latitude, pos.coords.longitude);
      },
      (geoErr) => {
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError(
            "Location permission denied. Enable location access in your browser to share live coordinates."
          );
          clearWatch();
          setTracking(false);
        } else {
          setError(geoErr.message || "Unable to read your current GPS location.");
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10_000,
        timeout: 15_000,
      }
    );
  }, [clearWatch, sendLocation]);

  useEffect(() => {
    return () => clearWatch();
  }, [clearWatch]);

  return {
    tracking,
    syncing,
    lastCoords,
    lastSentAt,
    error,
    start,
    stop,
  };
}
