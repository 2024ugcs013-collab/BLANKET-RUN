import { ulid } from "ulid";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../shared/lib";
import { keys } from "../../shared/keys";
import { encodeGeo } from "../../shared/geo";
import { assertGroup } from "../../shared/auth";
import { parseItemsJson } from "../../shared/validation";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (ev: AppSyncEvent<any>) => {
  const donorId = assertGroup(ev, "Donor");
  const { estimatedItems: rawEstimatedItems, pickupAddress, lat, lng, collectionPointId } = ev.arguments;
  const estimatedItems = parseItemsJson(rawEstimatedItems);

  const pickupId = `pck_${ulid()}`;
  const now = new Date().toISOString();
  const geohash5 = encodeGeo(lat, lng);

  const item = {
    ...keys.pickup(donorId, pickupId),
    entityType: "PickupRequest",
    pickupId,
    donorId,
    status: "OPEN",
    estimatedItems,
    pickupAddress,
    lat,
    lng,
    geohash5,
    collectionPointId,
    volunteerId: null,
    items: null,
    otp: null,
    GSI3PK: `PICKUP#${pickupId}`,
    GSI3SK: "METADATA",
    GSI4PK: `GEO#${geohash5}`,
    GSI4SK: `PICKUP#${now}#${pickupId}`,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  await ddb.send(new PutCommand({ TableName: TABLE, Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
  return item;
};