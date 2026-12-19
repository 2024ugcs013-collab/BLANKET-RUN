import { ulid } from "ulid";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE, sum } from "../../shared/lib";
import { keys } from "../../shared/keys";
import { encodeGeo } from "../../shared/geo";
import { assertGroup } from "../../shared/auth";
import { parseItemsJson } from "../../shared/validation";
import { AppSyncEvent, Lines } from "../../shared/types";

export const handler = async (ev: AppSyncEvent<any>) => {
  const shelterId = assertGroup(ev, "Shelter");
  const { shelterName, urgency, requestedItems: rawRequestedItems, lat, lng } = ev.arguments;
  const requestedItems = parseItemsJson(rawRequestedItems);

  const requestId = `req_${ulid()}`;
  const now = new Date().toISOString();
  const geohash5 = encodeGeo(lat, lng);

  const lines: Lines = {};
  for (const [k, q] of Object.entries(requestedItems)) {
    lines[k] = { requested: q, claimed: 0, delivered: 0, remaining: q };
  }
  const remainingTotal = sum(requestedItems);

  const item = {
    ...keys.request(shelterId, requestId),
    entityType: "ShelterRequest",
    requestId,
    shelterId,
    shelterName,
    urgency,
    lines,
    remainingTotal,
    status: "OPEN",
    geohash5,
    lat,
    lng,
    GSI2PK: `SHELTER#${shelterId}`,
    GSI2SK: `REQ#OPEN#${urgency}#${now}#${requestId}`,
    GSI3PK: `REQ#${requestId}`,
    GSI3SK: "METADATA",
    GSI4PK: `GEO#${geohash5}`,
    GSI4SK: `REQ#${urgency}#${requestId}`,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  await ddb.send(new PutCommand({ TableName: TABLE, Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
  return item;
};