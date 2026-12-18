import { ITEM_META, ITEM_TYPES } from "@/lib/constants";
import type { ItemType } from "@/types/api";

const IST_TIMEZONE = "Asia/Kolkata";

function toDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatIstDateTime(value?: string | number | Date | null): string {
  if (value == null || value === "") return "—";
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return "—";
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: IST_TIMEZONE,
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(d) + " IST"
  );
}

export function formatIstDate(value?: string | number | Date | null): string {
  if (value == null || value === "") return "—";
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatIstTime(value?: string | number | Date | null): string {
  if (value == null || value === "") return "—";
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return "—";
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: IST_TIMEZONE,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(d) + " IST"
  );
}

export function toIstDateInput(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatRelativeTime(value?: string | number | Date | null): string {
  if (value == null || value === "") return "—";
  const d = toDate(value);
  const diffMs = Date.now() - d.getTime();
  if (Number.isNaN(diffMs)) return "—";
  const absSec = Math.floor(Math.abs(diffMs) / 1000);
  if (absSec < 45) return diffMs >= 0 ? "Just now" : "In a moment";
  const mins = Math.floor(absSec / 60);
  if (mins < 60) return diffMs >= 0 ? `${mins}m ago` : `in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return diffMs >= 0 ? `${hrs}h ago` : `in ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return diffMs >= 0 ? `${days}d ago` : `in ${days}d`;
}

export function formatCountdown(
  targetEpochMs: number,
  nowMs: number = Date.now()
): { expired: boolean; remainingMs: number; label: string } {
  const remainingMs = Math.max(0, targetEpochMs - nowMs);
  const expired = remainingMs <= 0;
  const totalSec = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const label =
    hours > 0
      ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
      : `${pad(minutes)}:${pad(seconds)}`;
  return { expired, remainingMs, label };
}

export function sumItems(items?: Record<string, number> | null): number {
  if (!items) return 0;
  return Object.values(items).reduce((acc, qty) => acc + (Number(qty) || 0), 0);
}

export function formatItemsSummary(items?: Record<string, number> | null): string {
  if (!items) return "No items";
  const parts: string[] = [];
  for (const type of ITEM_TYPES) {
    const qty = items[type];
    if (qty && qty > 0) {
      const meta = ITEM_META[type];
      parts.push(`${qty} ${qty === 1 ? meta.label : meta.pluralLabel}`);
    }
  }
  for (const [k, qty] of Object.entries(items)) {
    if (!ITEM_TYPES.includes(k as ItemType) && qty > 0) {
      parts.push(`${qty} ${k}`);
    }
  }
  return parts.length > 0 ? parts.join(" · ") : "No items";
}

export function formatDistanceKm(km?: number | null): string {
  if (km == null || Number.isNaN(km)) return "—";
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export function formatCoordinates(lat?: number, lng?: number): string {
  if (lat == null || lng == null) return "—";
  return `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E`;
}

export function sanitizeItemMap(
  items: Record<string, number>
): Record<string, number> {
  const cleaned: Record<string, number> = {};
  for (const [key, value] of Object.entries(items)) {
    if (Number.isInteger(value) && value > 0) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}
