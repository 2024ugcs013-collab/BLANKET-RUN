import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getPickup, getVolunteer } from "../../shared/queries";
import { TABLE, readIdem, idemPut, transactWithRetry, DomainError } from "../../shared/lib";
import { isPickupWindowExpired } from "../../shared/escalation";
import { AppSyncEvent } from "../../shared/types";

const OP = "ACCEPT_PICKUP";

export const handler = async (ev: AppSyncEvent<{ donorId: string; pickupId: string; idempotencyKey: string }>) => {
  const vol = assertGroup(ev, "Volunteer");
  const { donorId, pickupId, idempotencyKey } = ev.arguments;
  if (await readIdem(OP, idempotencyKey)) return getPickup(donorId, pickupId);

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  await getVolunteer(vol);
  const p = await getPickup(donorId, pickupId);
  if (p.status !== "OPEN") throw new DomainError("ALREADY_ACCEPTED");
  if (p.isTimedOut === true || isPickupWindowExpired(p.slotStartAt, p.slotEndAt, nowMs)) {
    throw new DomainError("PICKUP_TIMED_OUT");
  }
  if (p.isActivate === false) throw new DomainError("PICKUP_NOT_ACTIVATED");

  return transactWithRetry(async () => ({
    items: [
      idemPut(OP, idempotencyKey, pickupId, nowMs),
      {
        Update: {
          TableName: TABLE,
          Key: keys.pickup(donorId, pickupId),
          UpdateExpression:
            "SET #status = :acc, volunteerId = :vol, acceptedAt = :now, updatedAt = :now, #v = #v + :one, GSI1PK = :g1pk, GSI1SK = :g1sk REMOVE GSI4PK, GSI4SK",
          ConditionExpression:
            "attribute_exists(PK) AND #status = :open AND (attribute_not_exists(isActivate) OR isActivate = :true) AND (attribute_not_exists(isTimedOut) OR isTimedOut = :false)",
          ExpressionAttributeNames: { "#status": "status", "#v": "version" },
          ExpressionAttributeValues: {
            ":acc": "ACCEPTED",
            ":open": "OPEN",
            ":true": true,
            ":false": false,
            ":vol": vol,
            ":now": now,
            ":one": 1,
            ":g1pk": `VOL#${vol}`,
            ":g1sk": `PICKUP#ACCEPTED#${p.createdAt}#${pickupId}`,
          },
        },
      },
      {
        Update: {
          TableName: TABLE,
          Key: keys.volunteer(vol),
          UpdateExpression: "ADD activePickups :one SET updatedAt = :now",
          ConditionExpression: "activePickups < maxActivePickups",
          ExpressionAttributeValues: { ":one": 1, ":now": now },
        },
      },
    ],
    idemIndex: 0,
    failureMap: { 1: "ALREADY_ACCEPTED", 2: "TOO_MANY_ACTIVE_PICKUPS" },
    result: { pickupId, status: "ACCEPTED" },
    replay: () => getPickup(donorId, pickupId),
  }));
};