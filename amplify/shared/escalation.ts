import { DomainError } from "./lib";

export const ESCALATION_WINDOW_MS = 18 * 60 * 60 * 1000;
const DEFAULT_SLOT_DURATION_MS = 2 * 60 * 60 * 1000;

export function parseOptionalIsoTimestamp(raw: unknown): string | undefined {
  if (raw == null) return undefined;
  if (typeof raw !== "string") {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }
  return new Date(ms).toISOString();
}

export function isPickupWithinEscalationWindow(
  slotStartAt?: string | null,
  slotEndAt?: string | null,
  nowMs: number = Date.now()
): boolean {
  if (!slotStartAt) return false;
  const startMs = Date.parse(slotStartAt);
  const endMs = slotEndAt ? Date.parse(slotEndAt) : startMs + DEFAULT_SLOT_DURATION_MS;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  return startMs <= nowMs + ESCALATION_WINDOW_MS && endMs > nowMs;
}
