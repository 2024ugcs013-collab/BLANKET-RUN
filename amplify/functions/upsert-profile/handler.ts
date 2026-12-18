import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../shared/lib";
import { keys } from "../../shared/keys";
import { encodeGeo } from "../../shared/geo";
import { assertGroup } from "../../shared/auth";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (ev: AppSyncEvent<any>) => {
  const sub = assertGroup(ev, ["Donor", "Volunteer", "Shelter", "Admin"]);
  const { role, name, phone, email, address, lat, lng, vehicleCapacityUnits, collectionPointId } = ev.arguments;
  const now = new Date().toISOString();
  const geohash5 = lat != null && lng != null ? encodeGeo(lat, lng) : undefined;

  let item: Record<string, any>;
  if (role === "Volunteer") {
    const cap = vehicleCapacityUnits ?? 40;
    item = {
      ...keys.volunteer(sub),
      entityType: "Volunteer",
      volunteerId: sub,
      name,
      phone,
      vehicleCapacityUnits: cap,
      remainingCapacity: cap,
      activeClaims: 0,
      activePickups: 0,
      maxActivePickups: 3,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
  } else if (role === "Shelter") {
    item = {
      ...keys.shelter(sub),
      entityType: "Shelter",
      shelterId: sub,
      name,
      address,
      contactPhone: phone,
      contactEmail: email,
      lat,
      lng,
      geohash5,
      isActive: true,
      GSI4PK: `GEO#${geohash5}`,
      GSI4SK: `SHELTER#${sub}`,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
  } else if (role === "Admin") {
    item = {
      ...keys.cp(collectionPointId),
      entityType: "CollectionPoint",
      collectionPointId,
      adminSub: sub,
      name,
      address,
      lat,
      lng,
      geohash5,
      isActive: true,
      GSI4PK: `GEO#${geohash5}`,
      GSI4SK: `CP#${collectionPointId}`,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
  } else {
    item = {
      ...keys.donor(sub),
      entityType: "Donor",
      donorId: sub,
      name,
      phone,
      email,
      address,
      lat,
      lng,
      geohash5,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
  }

  await ddb.send(new PutCommand({ TableName: TABLE, Item: item }));
  return item;
};