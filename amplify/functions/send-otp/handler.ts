import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getPickup, getClaim } from "../../shared/queries";
import { ddb, TABLE, DomainError } from "../../shared/lib";
import { canonicalJson, sha256, validateItems } from "../../shared/validation";
import { buildInlineOtp, generateOtp, sendViaSesOrDemo } from "../../shared/otp";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (
  ev: AppSyncEvent<{ purpose: "PICKUP" | "DELIVERY"; refId: string; donorId?: string; items?: Record<string, number> }>
) => {
  const vol = assertGroup(ev, "Volunteer");
  const { purpose, refId, donorId, items } = ev.arguments;
  const otp = generateOtp();
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();

  if (purpose === "PICKUP") {
    if (!donorId || !items) throw new DomainError("MISSING_PICKUP_FIELDS");
    validateItems(items);
    const pickup = await getPickup(donorId, refId);
    const payloadHash = sha256(canonicalJson(items));
    const otpObj = buildInlineOtp("PICKUP", refId, otp, payloadHash, nowMs, pickup.otp?.resendCount || 0);

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: keys.pickup(donorId, refId),
        UpdateExpression: "SET #status = :await, items = :items, itemsHash = :h, otp = :otp, updatedAt = :now",
        ConditionExpression: "volunteerId = :vol AND (#status = :acc OR #status = :await)",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":await": "AWAITING_OTP",
          ":acc": "ACCEPTED",
          ":vol": vol,
          ":items": items,
          ":h": payloadHash,
          ":otp": otpObj,
          ":now": now,
        },
      })
    );

    const donor = (await ddb.send(new GetCommand({ TableName: TABLE, Key: keys.donor(donorId) }))).Item;
    await sendViaSesOrDemo(donorId, refId, donor?.email, otp, nowMs, donor?.phone);
  } else {
    const claim = await getClaim(refId);
    const payloadHash = sha256(canonicalJson(claim.items));
    const otpObj = buildInlineOtp("DELIVERY", refId, otp, payloadHash, nowMs, claim.otp?.resendCount || 0);

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: keys.claim(refId),
        UpdateExpression: "SET otp = :otp, updatedAt = :now",
        ConditionExpression: "volunteerId = :vol AND #status = :p",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: { ":vol": vol, ":p": "PICKED_UP", ":otp": otpObj, ":now": now },
      })
    );

    const shelter = (await ddb.send(new GetCommand({ TableName: TABLE, Key: keys.shelter(claim.shelterId) }))).Item;
    await sendViaSesOrDemo(claim.shelterId, refId, shelter?.contactEmail, otp, nowMs, shelter?.contactPhone);
  }

  return { sent: true, purpose, refId, expiresAt: nowMs + 600_000 };
};