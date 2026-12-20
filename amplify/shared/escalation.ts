import { DomainError } from "./lib";

export const ACTIVATION_WINDOW_MS = 2 * 60 * 60 * 1000;
export const ESCALATION_WINDOW_MS = ACTIVATION_WINDOW_MS;
const DEFAULT_SLOT_DURATION_MS = 2 * 60 * 60 * 1000;

export const INITIAL_PICKUP_RADIUS_KM = 5;
export const PICKUP_RADIUS_STEPS_KM = [5, 10, 15, 25, 35] as const;
export const MAX_PICKUP_RADIUS_KM =
  PICKUP_RADIUS_STEPS_KM[PICKUP_RADIUS_STEPS_KM.length - 1];
export const RADIUS_EXPANSION_INTERVAL_MINUTES = 5;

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

export function isPickupWithinActivationWindow(
  slotStartAt?: string | null,
  slotEndAt?: string | null,
  nowMs: number = Date.now()
): boolean {
  if (!slotStartAt) return false;
  const startMs = Date.parse(slotStartAt);
  const endMs = slotEndAt ? Date.parse(slotEndAt) : startMs + DEFAULT_SLOT_DURATION_MS;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  return startMs <= nowMs + ACTIVATION_WINDOW_MS && endMs > nowMs;
}

export const isPickupWithinEscalationWindow = isPickupWithinActivationWindow;

export function isPickupWindowExpired(
  slotStartAt?: string | null,
  slotEndAt?: string | null,
  nowMs: number = Date.now()
): boolean {
  if (!slotEndAt && !slotStartAt) return false;
  const endMs = slotEndAt
    ? Date.parse(slotEndAt)
    : Date.parse(slotStartAt!) + DEFAULT_SLOT_DURATION_MS;
  return Number.isFinite(endMs) && endMs <= nowMs;
}

export function buildPickupTimeoutMessage(availabilitySlot?: string | null): string {
  const windowLabel = availabilitySlot?.trim()
    ? `your ${availabilitySlot.trim()} window`
    : "this pickup window";
  return `We're really sorry—our volunteers were fully occupied during ${windowLabel} and couldn't reach you in time. Thank you so much for your kindness in donating warmth! Whenever you're ready, please choose a new date and 2-hour slot to reschedule.`;
}

export function getNextPickupRadius(currentRadiusKm: number): number | null {
  for (const step of PICKUP_RADIUS_STEPS_KM) {
    if (step > currentRadiusKm) return step;
  }
  return null;
}
