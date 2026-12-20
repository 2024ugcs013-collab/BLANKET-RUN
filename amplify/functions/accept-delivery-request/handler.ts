import { ulid } from "ulid";
import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getClaim, getCollectionPointOptional, getRequest, getVolunteer } from "../../shared/queries";
import {
  TABLE,
  readIdem,
  idemPut,
  lineGuards,
  requestUpdate,
  reserveStock,
  recalc,
  sum,
  transactWithRetry,
  DomainError,
} from "../../shared/lib";
import { parseItemsJson } from "../../shared/validation";
import { scheduleClaimTimeout } from "../../shared/scheduler";
import { AppSyncEvent } from "../../shared/types";

const OP = "ACCEPT_DELIVERY";

export const handler = async (
  ev: AppSyncEvent<{
    shelterId: string;
    requestId: string;
    collectionPointId: string;
    items: Record<string, number> | string;
    idempotencyKey: string;
  }>
) => {
  const volunteerId = assertGroup(ev, "Volunteer");
  const { shelterId, requestId, collectionPointId, items: rawItems, idempotencyKey } = ev.arguments;
  const items = parseItemsJson(rawItems);

  const existing = await readIdem(OP, idempotencyKey);
  if (existing) return getClaim(existing.resourceId);

  await getVolunteer(volunteerId);
  const cp = await getCollectionPointOptional(collectionPointId);

  const claimId = `clm_${ulid()}`;
  const totalUnits = sum(items);
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const claimExpiresAt = Math.floor(nowMs / 1000) + 7200;

  const result = await transactWithRetry(async () => {
    const req = await getRequest(shelterId, requestId);
    if (req.status !== "OPEN" && req.status !== "PARTIALLY_CLAIMED") {
      throw new DomainError("REQUEST_NOT_OPEN");
    }
    const lines = structuredClone(req.lines);
    for (const [k, q] of Object.entries(items)) {
      if (!lines[k] || lines[k].remaining < q) throw new DomainError("EXCEEDS_REMAINING");
      lines[k].claimed += q;
      recalc(lines[k]);
    }

    const baseGuards = lineGuards(items, "remaining");
    const guards = {
      expr: `(#status = :sOpen OR #status = :sPartial) AND ${baseGuards.expr}`,
      names: baseGuards.names,
      values: {
        ...baseGuards.values,
        ":sOpen": "OPEN",
        ":sPartial": "PARTIALLY_CLAIMED",
      },
    };
    const stockTxs = Object.entries(items).map(([k, q]) => reserveStock(collectionPointId, k, q, now));
    const claimItem = {
      ...keys.claim(claimId),
      entityType: "Claim",
      claimId,
      volunteerId,
      collectionPointId,
      shelterId,
      requestId,
      items,
      totalUnits,
      snapshot: {
        shelterName: req.shelterName,
        urgency: req.urgency,
        collectionPointName: cp?.name || collectionPointId,
      },
      status: "CLAIMED",
      otp: null,
      claimExpiresAt,
      GSI1PK: `VOL#${volunteerId}`,
      GSI1SK: `CLAIM#CLAIMED#${now}#${claimId}`,
      GSI2PK: `SHELTER#${shelterId}`,
      GSI2SK: `CLAIM#CLAIMED#${now}#${claimId}`,
      GSI3PK: `REQ#${requestId}`,
      GSI3SK: `CLAIM#CLAIMED#${now}#${claimId}`,
      GSI4PK: `CPQ#${collectionPointId}`,
      GSI4SK: `CLAIM#CLAIMED#${now}#${claimId}`,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };

    const failureMap: Record<number, string> = { 1: "EXCEEDS_REMAINING" };
    stockTxs.forEach((_, idx) => (failureMap[2 + idx] = "INSUFFICIENT_STOCK"));
    failureMap[2 + stockTxs.length] = "INSUFFICIENT_VEHICLE_CAPACITY";

    return {
      items: [
        idemPut(OP, idempotencyKey, claimId, nowMs),
        requestUpdate(req, lines, now, guards),
        ...stockTxs,
        {
          Update: {
            TableName: TABLE,
            Key: keys.volunteer(volunteerId),
            UpdateExpression: "ADD remainingCapacity :neg, activeClaims :one SET updatedAt = :now",
            ConditionExpression: "remainingCapacity >= :t",
            ExpressionAttributeValues: { ":neg": -totalUnits, ":one": 1, ":t": totalUnits, ":now": now },
          },
        },
        { Put: { TableName: TABLE, Item: claimItem, ConditionExpression: "attribute_not_exists(PK)" } },
      ],
      idemIndex: 0,
      retryIndices: [1],
      failureMap,
      result: claimItem,
      replay: async () => {
        const rec = await readIdem(OP, idempotencyKey);
        return getClaim(rec!.resourceId);
      },
    };
  });

  await scheduleClaimTimeout(claimId, claimExpiresAt);
  return result;
};