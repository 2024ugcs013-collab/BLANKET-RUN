import test from "node:test";
import assert from "node:assert/strict";
import { hasRequestedIncrease, buildFullLines } from "../amplify/shared/validation";
import { mockApi } from "../src/lib/mock-data";

import type { RequestLine } from "../src/types/api";

interface UpdateResult {
  requestId: string;
  lines: Record<string, RequestLine>;
  cancelled: boolean;
}

test("hasRequestedIncrease detects increases, additions, decreases, and unchanged targets", () => {
  const lines = buildFullLines({ BLANKET: 10, JACKET: 4 });

  assert.equal(hasRequestedIncrease(lines, { BLANKET: 10, JACKET: 4 }), false);
  assert.equal(hasRequestedIncrease(lines, { BLANKET: 8, JACKET: 4 }), false);
  assert.equal(hasRequestedIncrease(lines, { BLANKET: 8 }), false); // JACKET reduced to 0
  assert.equal(hasRequestedIncrease(lines, { BLANKET: 11, JACKET: 4 }), true);
  assert.equal(hasRequestedIncrease(lines, { BLANKET: 8, JACKET: 5 }), true);
  assert.equal(hasRequestedIncrease(lines, { BLANKET: 10, JACKET: 4, SOCKS: 1 }), true);
});

test("mockApi.updateShelterRequest allows increase/decrease before pickup and only decrease after pickup", async () => {
  const req = await mockApi.createShelterRequest({
    shelterName: "Test Shelter Mid-Route",
    urgency: "2_HIGH",
    requestedItems: { BLANKET: 10, JACKET: 4 },
    lat: 28.6675,
    lng: 77.2285,
  });

  // Ensure hub stock exists for volunteer claim
  await mockApi.adjustStock({
    collectionPointId: "cp_01J9A",
    itemType: "BLANKET",
    delta: 10,
  });
  await mockApi.adjustStock({
    collectionPointId: "cp_01J9A",
    itemType: "JACKET",
    delta: 10,
  });

  // Volunteer claims BLANKET (CLAIMED, not picked up yet)
  const claim1 = await mockApi.acceptDeliveryRequest({
    shelterId: req.shelterId,
    requestId: req.requestId,
    collectionPointId: "cp_01J9A",
    items: { BLANKET: 4 },
    idempotencyKey: `idem_clm1_${Date.now()}`,
  });

  // Another volunteer claims JACKET (CLAIMED, not picked up yet)
  const claim2 = await mockApi.acceptDeliveryRequest({
    shelterId: req.shelterId,
    requestId: req.requestId,
    collectionPointId: "cp_01J9A",
    items: { JACKET: 3 },
    idempotencyKey: `idem_clm2_${Date.now()}`,
  });

  // Before PICKED_UP: shelter can INCREASE freely
  const increased = (await mockApi.updateShelterRequest({
    requestId: req.requestId,
    requestedItems: { BLANKET: 12, JACKET: 5 },
    cancel: false,
  })) as UpdateResult;
  assert.equal(increased.lines.BLANKET.requested, 12);
  assert.equal(increased.lines.JACKET.requested, 5);

  // Before PICKED_UP: shelter can DECREASE freely (without conflicting with claims)
  const decreasedBeforePickup = (await mockApi.updateShelterRequest({
    requestId: req.requestId,
    requestedItems: { BLANKET: 10, JACKET: 4 },
    cancel: false,
  })) as UpdateResult;
  assert.equal(decreasedBeforePickup.lines.BLANKET.requested, 10);
  assert.equal(decreasedBeforePickup.lines.JACKET.requested, 4);

  // Volunteer departs collection point picking up claim1
  await mockApi.markPickedUp({ claimId: claim1.claimId });

  // After PICKED_UP: increasing an existing item must fail WITHOUT releasing claim2
  await assert.rejects(
    () =>
      mockApi.updateShelterRequest({
        requestId: req.requestId,
        requestedItems: { BLANKET: 10, JACKET: 5 },
        cancel: false,
      }),
    (err: any) => err?.code === "CANNOT_INCREASE_AFTER_PICKUP"
  );

  // claim2 must still be CLAIMED (not prematurely released!)
  const claim2AfterRejectedIncrease = await mockApi.getClaimById({ claimId: claim2.claimId });
  assert.equal(claim2AfterRejectedIncrease?.status, "CLAIMED");

  // After PICKED_UP: adding a new item (SOCKS from 0 -> 2) must fail
  await assert.rejects(
    () =>
      mockApi.updateShelterRequest({
        requestId: req.requestId,
        requestedItems: { BLANKET: 8, JACKET: 4, SOCKS: 2 },
        cancel: false,
      }),
    (err: any) => err?.code === "CANNOT_INCREASE_AFTER_PICKUP"
  );

  // After PICKED_UP: decreasing quantities is allowed; conflicting un-picked-up claim2 is trimmed to the new target
  const decreasedAfterPickup = (await mockApi.updateShelterRequest({
    requestId: req.requestId,
    requestedItems: { BLANKET: 7, JACKET: 2 },
    cancel: false,
  })) as UpdateResult;
  assert.equal(decreasedAfterPickup.lines.BLANKET.requested, 7);
  assert.equal(decreasedAfterPickup.lines.JACKET.requested, 2);

  const claim1StillInTransit = await mockApi.getClaimById({ claimId: claim1.claimId });
  const claim2Trimmed = await mockApi.getClaimById({ claimId: claim2.claimId });
  assert.equal(claim1StillInTransit?.status, "PICKED_UP");
  assert.equal(claim2Trimmed?.status, "CLAIMED");
  assert.equal(claim2Trimmed?.items.JACKET, 2);

  // After decreasing from 10 -> 7 while PICKED_UP, re-increasing back to 8 must fail
  await assert.rejects(
    () =>
      mockApi.updateShelterRequest({
        requestId: req.requestId,
        requestedItems: { BLANKET: 8, JACKET: 2 },
        cancel: false,
      }),
    (err: any) => err?.code === "CANNOT_INCREASE_AFTER_PICKUP"
  );

  // After PICKED_UP: decreasing below PICKED_UP units trims the in-transit claim to match target
  const trimmedInTransit = (await mockApi.updateShelterRequest({
    requestId: req.requestId,
    requestedItems: { BLANKET: 2 },
    cancel: false,
  })) as UpdateResult;
  assert.equal(trimmedInTransit.lines.BLANKET.requested, 2);
  assert.equal(trimmedInTransit.lines.BLANKET.claimed, 2);
  assert.equal(trimmedInTransit.lines.BLANKET.remaining, 0);
});
