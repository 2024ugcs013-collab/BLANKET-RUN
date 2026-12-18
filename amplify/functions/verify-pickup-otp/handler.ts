import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getPickup } from "../../shared/queries";
import { TABLE, readIdem, idemPut, receiveStock, transactWithRetry, DomainError } from "../../shared/lib";
import { validateItems } from "../../shared/validation";
import { AppSyncEvent } from "../../shared/types";

const OP = "VERIFY_PICKUP";

export const handler = async (
  ev: AppSyncEvent<{
    donorId: string;
    pickupId: string;
    items: Record<string, number>;
    otp: string;
    idempotencyKey: string;
  }>
) => {
  const vol = assertGroup(ev, "Volunteer");
  const { donorId, pickupId, items, otp, idempotencyKey } = ev.arguments;
  validateItems(items);

  if (await readIdem(OP, idempotencyKey)) return getPickup(donorId, pickupId);

  const pickup = await getPickup(donorId, pickupId);
  if (pickup.volunteerId !== vol || pickup.status !== "ACCEPTED") throw new DomainError("INVALID_PICKUP_STATE");
  if (!pickup.otp || pickup.otp !== otp) throw new DomainError("OTP_MISMATCH");

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();

  return transactWithRetry(async () => ({
    items: [
      idemPut(OP, idempotencyKey, pickupId, nowMs),
      {
        Update: {
          TableName: TABLE,
          Key: keys.pickup(donorId, pickupId),
          UpdateExpression:
            "SET #status = :c, items = :items, confirmedAt = :now, updatedAt = :now, GSI1SK = :g1, GSI4PK = :g4pk, GSI4SK = :g4sk REMOVE otp",
          ConditionExpression: "#status = :acc AND volunteerId = :vol AND otp = :otp",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: {
            ":c": "CONFIRMED",
            ":acc": "ACCEPTED",
            ":vol": vol,
            ":otp": otp,
            ":items": items,
            ":now": now,
            ":g1": `PICKUP#CONFIRMED#${pickup.createdAt}#${pickupId}`,
            ":g4pk": `CPQ#${pickup.collectionPointId}`,
            ":g4sk": `PICKUP#CONFIRMED#${pickup.createdAt}#${pickupId}`,
          },
        },
      },
      ...Object.entries(items).map(([k, q]) => receiveStock(pickup.collectionPointId, k, q, now)),
    ],
    idemIndex: 0,
    failureMap: { 1: "OTP_MISMATCH_OR_ALREADY_CONFIRMED" },
    result: { pickupId, status: "CONFIRMED", items },
    replay: () => getPickup(donorId, pickupId),
  }));
};