import { encodeGeo } from "./geo";
import { keys } from "./keys";
import { DomainError } from "./lib";

export const ALL_USER_ROLES = new Set(["Donor", "Volunteer", "Shelter", "Admin"]);

export function trimOptional(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

const PHONE_10_RE = /^\d{10}$/;

export function normalizePhone10(value: unknown): string | undefined {
  const trimmed = trimOptional(value);
  if (!trimmed) return undefined;
  if (!PHONE_10_RE.test(trimmed)) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }
  return trimmed;
}

export function parseLatLng(lat: unknown, lng: unknown): {
  hasLatLng: boolean;
  lat?: number;
  lng?: number;
  geohash5?: string;
} {
  const hasLat = typeof lat === "number" && Number.isFinite(lat);
  const hasLng = typeof lng === "number" && Number.isFinite(lng);
  if (hasLat !== hasLng) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }
  if (!hasLat || !hasLng) {
    return { hasLatLng: false };
  }
  return {
    hasLatLng: true,
    lat: lat as number,
    lng: lng as number,
    geohash5: encodeGeo(lat as number, lng as number),
  };
}

export function validateVehicleCapacity(value: unknown, defaultCap = 40): number {
  const parsed = value == null ? defaultCap : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 200) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }
  return parsed;
}

export function buildVolunteerItem(params: {
  sub: string;
  name: string;
  phone?: string;
  email?: string;
  vehicleCapacityUnits: number;
  live_lat?: number | null;
  live_long?: number | null;
  now: string;
  existing?: Record<string, any>;
}): Record<string, any> {
  const {
    sub,
    name,
    phone,
    email,
    vehicleCapacityUnits,
    live_lat,
    live_long,
    now,
    existing,
  } = params;
  const oldCap =
    typeof existing?.vehicleCapacityUnits === "number"
      ? existing.vehicleCapacityUnits
      : vehicleCapacityUnits;
  const oldRem =
    typeof existing?.remainingCapacity === "number" ? existing.remainingCapacity : oldCap;
  const usedCap = Math.max(0, oldCap - oldRem);
  if (vehicleCapacityUnits < usedCap) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }

  return {
    ...keys.volunteer(sub),
    entityType: "Volunteer",
    volunteerId: sub,
    name,
    phone: phone ?? existing?.phone,
    ...(email || existing?.email ? { email: email ?? existing?.email } : {}),
    vehicleCapacityUnits,
    remainingCapacity: existing ? Math.max(0, vehicleCapacityUnits - usedCap) : vehicleCapacityUnits,
    activeClaims: existing?.activeClaims ?? 0,
    activePickups: existing?.activePickups ?? 0,
    maxActivePickups: existing?.maxActivePickups ?? 3,
    live_lat: live_lat ?? existing?.live_lat ?? null,
    live_long: live_long ?? existing?.live_long ?? null,
    version: typeof existing?.version === "number" ? existing.version + 1 : 1,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export function buildShelterItem(params: {
  sub: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  lat?: number;
  lng?: number;
  geohash5?: string;
  now: string;
  existing?: Record<string, any>;
}): Record<string, any> {
  const { sub, name, phone, email, address, lat, lng, geohash5, now, existing } = params;
  const resolvedLat = lat ?? existing?.lat;
  const resolvedLng = lng ?? existing?.lng;
  const resolvedGeo = geohash5 ?? existing?.geohash5;

  return {
    ...keys.shelter(sub),
    entityType: "Shelter",
    shelterId: sub,
    name,
    address: address ?? existing?.address,
    contactPhone: phone ?? existing?.contactPhone,
    contactEmail: email ?? existing?.contactEmail,
    lat: resolvedLat,
    lng: resolvedLng,
    geohash5: resolvedGeo,
    isActive: existing?.isActive ?? true,
    ...(resolvedGeo ? { GSI4PK: `GEO#${resolvedGeo}`, GSI4SK: `SHELTER#${sub}` } : {}),
    version: typeof existing?.version === "number" ? existing.version + 1 : 1,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export function buildCollectionPointItem(params: {
  collectionPointId: string;
  adminSub: string;
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
  geohash5?: string;
  now: string;
  existing?: Record<string, any>;
}): Record<string, any> {
  const { collectionPointId, adminSub, name, address, lat, lng, geohash5, now, existing } = params;
  const resolvedLat = lat ?? existing?.lat;
  const resolvedLng = lng ?? existing?.lng;
  const resolvedGeo = geohash5 ?? existing?.geohash5;

  return {
    ...keys.cp(collectionPointId),
    entityType: "CollectionPoint",
    collectionPointId,
    adminSub,
    name,
    address: address ?? existing?.address,
    lat: resolvedLat,
    lng: resolvedLng,
    geohash5: resolvedGeo,
    isActive: existing?.isActive ?? true,
    ...(resolvedGeo ? { GSI4PK: `GEO#${resolvedGeo}`, GSI4SK: `CP#${collectionPointId}` } : {}),
    version: typeof existing?.version === "number" ? existing.version + 1 : 1,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export function buildDonorItem(params: {
  sub: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  lat?: number;
  lng?: number;
  geohash5?: string;
  now: string;
  existing?: Record<string, any>;
}): Record<string, any> {
  const { sub, name, phone, email, address, lat, lng, geohash5, now, existing } = params;
  return {
    ...keys.donor(sub),
    entityType: "Donor",
    donorId: sub,
    name,
    phone: phone ?? existing?.phone,
    email: email ?? existing?.email,
    address: address ?? existing?.address,
    lat: lat ?? existing?.lat,
    lng: lng ?? existing?.lng,
    geohash5: geohash5 ?? existing?.geohash5,
    version: typeof existing?.version === "number" ? existing.version + 1 : 1,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}
