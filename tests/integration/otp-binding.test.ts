import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { handler as createPickup } from "../../amplify/functions/create-pickup-request/handler";
import { handler as acceptPickup } from "../../amplify/functions/accept-pickup-request/handler";
import { handler as verifyPickupOtp } from "../../amplify/functions/verify-pickup-otp/handler";

test("verifyPickupOtp rejects wrong OTP, confirms with valid OTP and items, and rejects reuse", async () => {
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

  // Wrong OTP must fail
  await assert.rejects(
    verifyPickupOtp({
      identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
      arguments: {
        donorId: "don_01J9G",
        pickupId: pickup.pickupId,
        items: { BLANKET: 6 },
        otp: "000000",
        idempotencyKey: crypto.randomUUID(),
      },
    }),
    /OTP_MISMATCH/
  );

  // Valid OTP with edited items must confirm pickup
  const confirmed = await verifyPickupOtp({
    identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
    arguments: {
      donorId: "don_01J9G",
      pickupId: pickup.pickupId,
      items: { BLANKET: 6 },
      otp: pickup.otp,
      idempotencyKey: crypto.randomUUID(),
    },
  });
  assert.equal(confirmed.status, "CONFIRMED");

  // Reusing the same OTP after confirmation must fail
  await assert.rejects(
    verifyPickupOtp({
      identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
      arguments: {
        donorId: "don_01J9G",
        pickupId: pickup.pickupId,
        items: { BLANKET: 6 },
        otp: pickup.otp,
        idempotencyKey: crypto.randomUUID(),
      },
    }),
    /INVALID_PICKUP_STATE/
  );
});