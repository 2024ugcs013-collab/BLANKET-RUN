import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../amplify/shared/lib";
import { keys } from "../../amplify/shared/keys";
import { handler as createPickup } from "../../amplify/functions/create-pickup-request/handler";
import { handler as acceptPickup } from "../../amplify/functions/accept-pickup-request/handler";
import { handler as sendOtp } from "../../amplify/functions/send-otp/handler";
import { handler as verifyPickupOtp } from "../../amplify/functions/verify-pickup-otp/handler";

test("editing items invalidates old OTP and 5 wrong guesses lock it out", async () => {
  const pickup = await createPickup({
    identity: { sub: "don_01J9G", groups: ["Donor"] },
    arguments: {
      estimatedItems: { BLANKET: 4 },
      pickupAddress: "Saket, New Delhi",
      lat: 28.5245,
      lng: 77.2066,
      collectionPointId: "cp_01J9A",
    },
  });

  await acceptPickup({
    identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
    arguments: { donorId: "don_01J9G", pickupId: pickup.pickupId, idempotencyKey: crypto.randomUUID() },
  });

  await sendOtp({
    identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
    arguments: { purpose: "PICKUP", refId: pickup.pickupId, donorId: "don_01J9G", items: { BLANKET: 4 } },
  });
  const oldOtp = (await ddb.send(new GetCommand({ TableName: TABLE, Key: keys.notif("don_01J9G", pickup.pickupId) })))
    .Item!.otp;

  // Volunteer edits items and resends OTP
  await sendOtp({
    identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
    arguments: { purpose: "PICKUP", refId: pickup.pickupId, donorId: "don_01J9G", items: { BLANKET: 6 } },
  });

  // Old OTP must fail
  await assert.rejects(
    verifyPickupOtp({
      identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
      arguments: { donorId: "don_01J9G", pickupId: pickup.pickupId, otp: oldOtp, idempotencyKey: crypto.randomUUID() },
    }),
    /OTP_MISMATCH/
  );

  // Exhaust remaining 4 attempts
  for (let i = 0; i < 4; i++) {
    await assert.rejects(
      verifyPickupOtp({
        identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
        arguments: { donorId: "don_01J9G", pickupId: pickup.pickupId, otp: "000000", idempotencyKey: crypto.randomUUID() },
      }),
      /OTP_MISMATCH/
    );
  }

  // 6th attempt must lock out even with the new valid OTP
  const newOtp = (await ddb.send(new GetCommand({ TableName: TABLE, Key: keys.notif("don_01J9G", pickup.pickupId) })))
    .Item!.otp;
  await assert.rejects(
    verifyPickupOtp({
      identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
      arguments: { donorId: "don_01J9G", pickupId: pickup.pickupId, otp: newOtp, idempotencyKey: crypto.randomUUID() },
    }),
    /OTP_EXPIRED_USED_OR_LOCKED/
  );
});