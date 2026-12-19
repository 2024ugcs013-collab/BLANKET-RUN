import ngeohash from "ngeohash";

export const encodeGeo = (lat: number, lng: number) => ngeohash.encode(lat, lng, 5);

export function geoCells(lat: number, lng: number, radiusKm = 15): string[] {
  const center = encodeGeo(lat, lng);
  const cells = new Set<string>([center, ...ngeohash.neighbors(center)]);

  const effectiveRadiusKm = Math.min(
    Math.max(1, Number.isFinite(radiusKm) ? radiusKm : 15),
    35
  );
  const stepLat = 0.035;
  const stepLng = 0.035;
  const latDelta = effectiveRadiusKm / 111.0;
  const lngDelta =
    effectiveRadiusKm / (111.0 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));

  for (let curLat = lat - latDelta; curLat <= lat + latDelta + 1e-6; curLat += stepLat) {
    if (curLat < -90 || curLat > 90) continue;
    for (let curLng = lng - lngDelta; curLng <= lng + lngDelta + 1e-6; curLng += stepLng) {
      if (curLng < -180 || curLng > 180) continue;
      if (haversineKm(lat, lng, curLat, curLng) <= effectiveRadiusKm + 5) {
        cells.add(encodeGeo(curLat, curLng));
      }
    }
  }

  return Array.from(cells);
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}