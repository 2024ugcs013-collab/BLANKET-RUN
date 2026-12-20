import crypto from "crypto";
import { PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE, DomainError } from "./lib";
import { keys } from "./keys";
import { InlineOtp } from "./types";

export const generateOtp = () => crypto.randomInt(100000, 999999).toString();

export function buildInlineOtp(otp: string, nowMs: number, prevResends = 0): InlineOtp {
  if (prevResends >= 3) throw new DomainError("OTP_RESEND_LIMIT");
  return {
    code: otp,
    expiresAt: nowMs + 600_000,
    attempts: 0,
    maxAttempts: 5,
    resendCount: prevResends + 1,
  };
}

export async function checkInlineOtp(
  key: Record<string, string>,
  _purpose: string,
  _refId: string,
  otp: string,
  volunteerId: string,
  requiredStatus: string | string[],
  nowMs: number
) {
  const statuses = Array.isArray(requiredStatus) ? requiredStatus : [requiredStatus];
  const statusValues: Record<string, unknown> = {};
  const statusExpr =
    statuses.length === 1
      ? ((statusValues[":st"] = statuses[0]), "#status = :st")
      : `(${statuses
          .map((st, idx) => {
            statusValues[`:st${idx}`] = st;
            return `#status = :st${idx}`;
          })
          .join(" OR ")})`;

  let rec: any;
  try {
    rec = (
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: key,
          UpdateExpression: "ADD otp.attempts :one",
          ConditionExpression:
            `volunteerId = :vol AND ${statusExpr} AND attribute_exists(otp) AND otp.attempts < otp.maxAttempts AND otp.expiresAt > :now`,
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: { ":one": 1, ":vol": volunteerId, ":now": nowMs, ...statusValues },
          ReturnValues: "ALL_NEW",
        })
      )
    ).Attributes;
  } catch (e: any) {
    if (e.name === "ConditionalCheckFailedException") throw new DomainError("OTP_EXPIRED_USED_OR_LOCKED");
    throw e;
  }

  if (rec.otp.code !== otp) {
    throw new DomainError("OTP_MISMATCH", `${rec.otp.maxAttempts - rec.otp.attempts} attempts left`);
  }
  return rec;
}

export async function saveOtpNotification(
  recipientSub: string,
  refId: string,
  otp: string,
  nowMs: number,
  purpose?: "PICKUP" | "DELIVERY",
  ttlMs = 600_000
) {
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        ...keys.notif(recipientSub, refId),
        entityType: "OtpNotif",
        ...(purpose ? { purpose } : {}),
        refId,
        otp,
        expiresAt: nowMs + ttlMs,
        ttl: Math.floor((nowMs + ttlMs) / 1000),
        createdAt: new Date(nowMs).toISOString(),
      },
    })
  );
}