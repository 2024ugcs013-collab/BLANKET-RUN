import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getPickup, getClaim } from "../../shared/queries";
import { ddb, TABLE, DomainError } from "../../shared/lib";
import { parseItemsJson } from "../../shared/validation";
import { buildInlineOtp, generateOtp, saveOtpNotification } from "../../shared/otp";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (
  ev: AppSyncEvent<{ purpose: "PICKUP" | "DELIVERY"; refId: string; donorId?: string; items?: Record<string, number> | string }>
) => {
  const vol = assertGroup(ev, "Volunteer");
  const { purpose, refId, donorId, items: rawItems } = ev.arguments;
  const otp = generateOtp();
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();

  if (purpose === "PICKUP") {
    if (!donorId || rawItems == null) throw new DomainError("MISSING_PICKUP_FIELDS");
    const items = parseItemsJson(rawItems);
    const totalItems = Object.values(items).reduce((sum, q) => sum + q, 0);
    const pickup = await getPickup(donorId, refId);
    const otpObj = buildInlineOtp(otp, nowMs, pickup.otp?.resendCount || 0);

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: keys.pickup(donorId, refId),
        UpdateExpression: "SET #status = :await, items = :items, totalItems = :totalItems, otp = :otp, updatedAt = :now",
        ConditionExpression: "volunteerId = :vol AND (#status = :acc OR #status = :await)",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":await": "AWAITING_OTP",
          ":acc": "ACCEPTED",
          ":vol": vol,
          ":items": items,
          ":totalItems": totalItems,
          ":otp": otpObj,
          ":now": now,
        },
      })
    );

    await saveOtpNotification(donorId, refId, otp, nowMs, "PICKUP");
  } else {
    const claim = await getClaim(refId);
    const otpObj = buildInlineOtp(otp, nowMs, claim.otp?.resendCount || 0);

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

    await saveOtpNotification(claim.shelterId, refId, otp, nowMs, "DELIVERY");
  }

  return { sent: true, purpose, refId, expiresAt: nowMs + 600_000 };
};