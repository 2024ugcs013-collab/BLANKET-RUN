import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../amplify/shared/lib";
import { keys } from "../../amplify/shared/keys";
import { getStock, getRequest } from "../../amplify/shared/queries";
import { handler as createReq } from "../../amplify/functions/create-shelter-request/handler";
import { handler as acceptDelivery } from "../../amplify/functions/accept-delivery-request/handler";
import { handler as cancelClaim } from "../../amplify/functions/cancel-claim/handler";
import { handler as updateReq } from "../../amplify/functions/update-shelter-request/handler";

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