import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../amplify/shared/lib";
import { keys } from "../amplify/shared/keys";
import { getStock, getRequest, getClaim } from "../amplify/shared/queries";
import { handler as createReq } from "../amplify/functions/create-shelter-request/handler";
import { handler as acceptDelivery } from "../amplify/functions/accept-delivery-request/handler";
import { handler as markPickedUp } from "../amplify/functions/mark-picked-up/handler";
import { handler as cancelClaim } from "../amplify/functions/cancel-claim/handler";
import { handler as updateReq } from "../amplify/functions/update-shelter-request/handler";

test("claim cancel racing with shelter mid-route reduce preserves stock invariant", async () => {
  const cpId = `cp_test_${crypto.randomUUID().slice(0, 6)}`;
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        ...keys.stock(cpId, "JACKET"),
        entityType: "Stock",
        collectionPointId: cpId,
        itemType: "JACKET",
        totalReceived: 10,
        availableQuantity: 10,
        reservedQuantity: 0,
        dispatchedQuantity: 0,
      },
    })
  );

  const req = await createReq({
    identity: { sub: "sh_01J9C", groups: ["Shelter"] },
    arguments: {
      shelterName: "Yamuna Pushta",
      urgency: "2_HIGH",
      requestedItems: { JACKET: 6 },
      lat: 28.6675,
      lng: 77.2285,
    },
  });

  const claim = await acceptDelivery({
    identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
    arguments: {
      shelterId: "sh_01J9C",
      requestId: req.requestId,
      collectionPointId: cpId,
      items: { JACKET: 6 },
      idempotencyKey: crypto.randomUUID(),
    },
  });

  await Promise.allSettled([
    cancelClaim({ identity: { sub: "vol_01J9E", groups: ["Volunteer"] }, arguments: { claimId: claim.claimId } }),
    updateReq({
      identity: { sub: "sh_01J9C", groups: ["Shelter"] },
      arguments: { requestId: req.requestId, cancel: true },
    }),
  ]);

  const stock = await getStock(cpId, "JACKET");
  const finalReq = await getRequest("sh_01J9C", req.requestId);
  assert.equal(stock.availableQuantity, 10);
  assert.equal(stock.reservedQuantity, 0);
  assert.equal(finalReq.lines.JACKET.claimed, 0);
});

test("mid-route decrease while volunteer is PICKED_UP returns decreased stock to hub", async () => {
  const cpId = `cp_test_${crypto.randomUUID().slice(0, 6)}`;
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        ...keys.stock(cpId, "BLANKET"),
        entityType: "Stock",
        collectionPointId: cpId,
        itemType: "BLANKET",
        totalReceived: 12,
        availableQuantity: 12,
        reservedQuantity: 0,
        dispatchedQuantity: 0,
      },
    })
  );

  const req = await createReq({
    identity: { sub: "sh_01J9C", groups: ["Shelter"] },
    arguments: {
      shelterName: "Yamuna Pushta",
      urgency: "1_CRITICAL",
      requestedItems: { BLANKET: 8 },
      lat: 28.6675,
      lng: 77.2285,
    },
  });

  const claim = await acceptDelivery({
    identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
    arguments: {
      shelterId: "sh_01J9C",
      requestId: req.requestId,
      collectionPointId: cpId,
      items: { BLANKET: 8 },
      idempotencyKey: crypto.randomUUID(),
    },
  });

  await markPickedUp({
    identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
    arguments: { claimId: claim.claimId },
  });

  await assert.rejects(
    async () =>
      updateReq({
        identity: { sub: "sh_01J9C", groups: ["Shelter"] },
        arguments: {
          requestId: req.requestId,
          requestedItems: { BLANKET: 10 },
          cancel: false,
        },
      }),
    /CANNOT_INCREASE_AFTER_PICKUP/
  );

  await updateReq({
    identity: { sub: "sh_01J9C", groups: ["Shelter"] },
    arguments: {
      requestId: req.requestId,
      requestedItems: { BLANKET: 5 },
      cancel: false,
    },
  });

  const stockAfterReduce = await getStock(cpId, "BLANKET");
  const updatedClaim = await getClaim(claim.claimId);
  const updatedReq = await getRequest("sh_01J9C", req.requestId);
  assert.equal(stockAfterReduce.availableQuantity, 7);
  assert.equal(stockAfterReduce.reservedQuantity, 5);
  assert.equal(updatedClaim.items.BLANKET, 5);
  assert.equal(updatedClaim.totalUnits, 5);
  assert.equal(updatedReq.lines.BLANKET.claimed, 5);

  await updateReq({
    identity: { sub: "sh_01J9C", groups: ["Shelter"] },
    arguments: {
      requestId: req.requestId,
      cancel: true,
    },
  });

  const stockAfterCancel = await getStock(cpId, "BLANKET");
  assert.equal(stockAfterCancel.availableQuantity, 12);
  assert.equal(stockAfterCancel.reservedQuantity, 0);
});