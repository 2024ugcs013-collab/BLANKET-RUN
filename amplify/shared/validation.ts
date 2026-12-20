import crypto from "crypto";
import { DomainError } from "./lib";
import { ITEM_TYPES, Lines } from "./types";

export { ITEM_TYPES };
export const ALLOWED_ITEMS = new Set<string>(ITEM_TYPES);

export function buildFullLines(requestedItems: Record<string, number> = {}): Lines {
  const lines: Lines = {};
  for (const itemType of ITEM_TYPES) {
    const qty = requestedItems[itemType] ?? 0;
    lines[itemType] = { requested: qty, claimed: 0, delivered: 0, remaining: qty };
  }
  return lines;
}

export function hasRequestedIncrease(lines: Lines, targets: Record<string, number>): boolean {
  for (const k of new Set([...ITEM_TYPES, ...Object.keys(lines), ...Object.keys(targets)])) {
    const currentRequested = lines[k]?.requested ?? 0;
    const nextRequested = targets[k] ?? 0;
    if (nextRequested > currentRequested) return true;
  }
  return false;
}

export function canonicalJson(obj: Record<string, number>): string {
  const sorted: Record<string, number> = {};
  for (const k of Object.keys(obj).sort()) sorted[k] = obj[k];
  return JSON.stringify(sorted);
}

export const sha256 = (data: string) => crypto.createHash("sha256").update(data).digest("hex");

export function validateItems(items: Record<string, number>) {
  const entries = Object.entries(items || {});
  if (entries.length === 0) throw new DomainError("EMPTY_ITEMS");
  for (const [k, v] of entries) {
    if (!ALLOWED_ITEMS.has(k)) throw new DomainError("INVALID_ITEM_TYPE", k);
    if (!Number.isInteger(v) || v <= 0) throw new DomainError("INVALID_QUANTITY", k);
  }
}

/**
 * Parses an AppSync AWSJSON item map argument (accepts either a JSON string or an already-parsed object)
 * and validates its item types and integer quantities.
 */
export function parseItemsJson(raw: unknown): Record<string, number> {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      throw new DomainError("INVALID_JSON");
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new DomainError("EMPTY_ITEMS");
  }
  const items = value as Record<string, number>;
  validateItems(items);
  return items;
}