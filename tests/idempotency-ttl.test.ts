import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../amplify/shared/lib";
import { keys } from "../../amplify/shared/keys";
import { handler as createReq } from "../../amplify/functions/create-shelter-request/handler";
import { handler as acceptDelivery } from "../../amplify/functions/accept-delivery-request/handler";

test("idempotency replay before and after 24h TTL expiry", async () => {
  const req = await createReq({
    identity: { sub: "sh_01J9C", groups: ["Shelter"] },
    arguments: {
      shelterName: "Yamuna Pushta",
      urgency: "3_NORMAL",
      requestedItems: { BLANKET: 6 },
      lat: 28.6675,
      lng: 77.2285,
    },
  });

  const idemKey = crypto.randomUUID();
  const payload = {
    identity: { sub: "vol_01J9E", groups: ["Volunteer"] },
    arguments: {
      shelterId: "sh_01J9C",
      requestId: req.requestId,
      collectionPointId: "cp_01J9A",
      items: { BLANKET: 2 },
      idempotencyKey: idemKey,
    },
  };

  const first = await acceptDelivery(payload);
  const replay = await acceptDelivery(payload);
  assert.equal(first.claimId, replay.claimId);

  // Simulate 24h TTL expiry by backdating ttl
  await ddb.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: keys.idemp("ACCEPT_DELIVERY", idemKey),
      UpdateExpression: "SET #ttl = :past",
      ExpressionAttributeNames: { "#ttl": "ttl" },
      ExpressionAttributeValues: { ":past": Math.floor(Date.now() / 1000) - 60 },
    })
  );

  const afterExpiry = await acceptDelivery(payload);
  assert.notEqual(first.claimId, afterExpiry.claimId);
});