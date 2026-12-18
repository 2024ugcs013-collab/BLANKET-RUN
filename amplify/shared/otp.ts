import crypto from "crypto";
import { PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import { ddb, TABLE, DomainError } from "./lib";
import { keys } from "./keys";
import { InlineOtp } from "./types";

const ses = new SESClient({});
const SECRET = () => process.env.OTP_HMAC_KEY || "dev-secret";

export const generateOtp = () => crypto.randomInt(100000, 999999).toString();

export const hmacOtp = (purpose: string, refId: string, otp: string, payloadHash: string) =>
  crypto.createHmac("sha256", SECRET()).update(`${purpose}:${refId}:${otp}:${payloadHash}`).digest("hex");

export function buildInlineOtp(
  purpose: string,
  refId: string,
  otp: string,
  payloadHash: string,
  nowMs: number,
  prevResends = 0
): InlineOtp {
  if (prevResends >= 3) throw new DomainError("OTP_RESEND_LIMIT");
  return {
    hash: hmacOtp(purpose, refId, otp, payloadHash),
    payloadHash,
    expiresAt: nowMs + 600_000,
    attempts: 0,
    maxAttempts: 5,
    resendCount: prevResends + 1,
  };
}

export async function checkInlineOtp(
  key: Record<string, string>,
  purpose: string,
  refId: string,
  otp: string,
  volunteerId: string,
  requiredStatus: string,
  nowMs: number
) {
  let rec: any;
  try {
    rec = (
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: key,
          UpdateExpression: "ADD otp.attempts :one",
          ConditionExpression:
            "volunteerId = :vol AND #status = :st AND attribute_exists(otp) AND otp.attempts < otp.maxAttempts AND otp.expiresAt > :now",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: { ":one": 1, ":vol": volunteerId, ":st": requiredStatus, ":now": nowMs },
          ReturnValues: "ALL_NEW",
        })
      )
    ).Attributes;
  } catch (e: any) {
    if (e.name === "ConditionalCheckFailedException") throw new DomainError("OTP_EXPIRED_USED_OR_LOCKED");
    throw e;
  }

  const expected = Buffer.from(rec.otp.hash);
  const actual = Buffer.from(hmacOtp(purpose, refId, otp, rec.otp.payloadHash));
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
    throw new DomainError("OTP_MISMATCH", `${rec.otp.maxAttempts - rec.otp.attempts} attempts left`);
  }
  return rec;
}

export async function sendViaSesOrDemo(recipientSub: string, refId: string, email: string | undefined, otp: string, nowMs: number) {
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        ...keys.notif(recipientSub, refId),
        entityType: "DemoOtpNotif",
        otp,
        ttl: Math.floor(nowMs / 1000) + 600,
        createdAt: new Date(nowMs).toISOString(),
      },
    })
  );
  if (process.env.SES_FROM_EMAIL && email) {
    await ses.send(
      new SendEmailCommand({
        Source: process.env.SES_FROM_EMAIL,
        Destination: { ToAddresses: [email] },
        Message: {
          Subject: { Data: "Blanket Run Verification OTP" },
          Body: { Text: { Data: `Your Blanket Run verification OTP is ${otp}. Valid for 10 minutes.` } },
        },
      })
    );
  }
}