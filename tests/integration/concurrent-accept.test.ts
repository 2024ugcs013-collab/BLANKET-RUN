import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../amplify/shared/lib";
import { keys } from "../../amplify/shared/keys";
import { getStock } from "../../amplify/shared/queries";
import { handler as createReq } from "../../amplify/functions/create-shelter-request/handler";
import { handler as acceptDelivery } from "../../amplify/functions/accept-delivery-request/handler";

test("2 volunteers racing on 1 request: only one wins, stock never oversold", async () => {
  const cpId = `cp_test_${crypto.randomUUID().slice(0, 6)}`;
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        ...keys.stock(cpId, "BLANKET"),
        entityType: "Stock",
        collectionPointId: cpId,
        itemType: "BLANKET",
        totalReceived: 5,
        availableQuantity: 5,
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
      requestedItems: { BLANKET: 5 },
      lat: 28.6675,
      lng: 77.2285,
    },
  });

  const [r1, r2] = await Promise.allSettled([
    acceptDelivery({
      identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
      arguments: {
        shelterId: "sh_01J9C",
        requestId: req.requestId,
        collectionPointId: cpId,
        items: { BLANKET: 4 },
        idempotencyKey: crypto.randomUUID(),
      },
    }),
    acceptDelivery({
      identity: { sub: "vol_01J9F", groups: ["Volunteer"] },
      arguments: {
        shelterId: "sh_01J9C",
        requestId: req.requestId,
        collectionPointId: cpId,
        items: { BLANKET: 4 },
        idempotencyKey: crypto.randomUUID(),
      },
    }),
  ]);

  const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
  const rejected = [r1, r2].filter((r) => r.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);

  const stock = await getStock(cpId, "BLANKET");
  assert.equal(stock.availableQuantity, 1);
  assert.equal(stock.reservedQuantity, 4);
});