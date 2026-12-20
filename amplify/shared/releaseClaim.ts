import { keys } from "./keys";
import { getClaim, getRequest } from "./queries";
import { lineGuards, recalc, releaseStock, requestUpdate, sum, transactWithRetry, DomainError, TxItem } from "./lib";
import { deleteClaimTimeout } from "./scheduler";

export function buildClaimReductionUpdate(params: {
  claim: Record<string, any>;
  returnedItems: Record<string, number>;
  reason: "VOLUNTEER_CANCEL" | "TIMEOUT" | "SHELTER_REDUCED";
  nowIso: string;
}): { txItem: TxItem; cancelled: boolean; returnedTotal: number } {
  const { claim, returnedItems, reason, nowIso } = params;
  const nextItems: Record<string, number> = {};
  for (const [k, qty] of Object.entries((claim.items || {}) as Record<string, number>)) {
    const remainingQty = qty - (returnedItems[k] ?? 0);
    if (remainingQty > 0) nextItems[k] = remainingQty;
  }

  const returnedTotal = sum(returnedItems);
  const nextTotal = Math.max(0, (claim.totalUnits ?? sum(claim.items || {})) - returnedTotal);
  const cancelled = nextTotal === 0 || Object.keys(nextItems).length === 0;

  const hasVersion = typeof claim.version === "number";
  const verCond = hasVersion ? "#cv = :cv" : "attribute_not_exists(#cv)";
  const nextVer = hasVersion ? claim.version + 1 : 1;

  if (cancelled) {
    const cancelledSk = `CLAIM#CANCELLED#${claim.createdAt}#${claim.claimId}`;
    return {
      cancelled: true,
      returnedTotal,
      txItem: {
        Update: {
          TableName: process.env.TABLE_NAME!,
          Key: keys.claim(claim.claimId),
          UpdateExpression:
            "SET #status = :can, cancelReason = :reason, #cv = :nextCv, updatedAt = :now, GSI1SK = :s, GSI2SK = :s, GSI3SK = :s REMOVE GSI4PK, GSI4SK, otp",
          ConditionExpression: `#status = :curStatus AND ${verCond}`,
          ExpressionAttributeNames: { "#status": "status", "#cv": "version" },
          ExpressionAttributeValues: {
            ":curStatus": claim.status,
            ...(hasVersion ? { ":cv": claim.version } : {}),
            ":can": "CANCELLED",
            ":reason": reason,
            ":nextCv": nextVer,
            ":now": nowIso,
            ":s": cancelledSk,
          },
        },
      },
    };
  }

  return {
    cancelled: false,
    returnedTotal,
    txItem: {
      Update: {
        TableName: process.env.TABLE_NAME!,
        Key: keys.claim(claim.claimId),
        UpdateExpression:
          "SET items = :nextItems, totalUnits = :nextTotal, #cv = :nextCv, updatedAt = :now",
        ConditionExpression: `#status = :curStatus AND ${verCond}`,
        ExpressionAttributeNames: { "#status": "status", "#cv": "version" },
        ExpressionAttributeValues: {
          ":curStatus": claim.status,
          ...(hasVersion ? { ":cv": claim.version } : {}),
          ":nextItems": nextItems,
          ":nextTotal": nextTotal,
          ":nextCv": nextVer,
          ":now": nowIso,
        },
      },
    },
  };
}

export async function releaseClaim(params: {
  claimId: string;
  reason: "VOLUNTEER_CANCEL" | "TIMEOUT" | "SHELTER_REDUCED";
  actorVolunteerId?: string;
}) {
  const { claimId, reason, actorVolunteerId } = params;
  const allowPickedUp = reason === "VOLUNTEER_CANCEL" || reason === "SHELTER_REDUCED";

  const res = await transactWithRetry(async () => {
    const claim = await getClaim(claimId);
    if (actorVolunteerId && claim.volunteerId !== actorVolunteerId) throw new DomainError("FORBIDDEN_OWNER");
    if (claim.status !== "CLAIMED" && !(allowPickedUp && claim.status === "PICKED_UP")) {
      throw new DomainError("CLAIM_NOT_RELEASABLE");
    }

    const req = await getRequest(claim.shelterId, claim.requestId);
    const nowIso = new Date().toISOString();
    const lines = structuredClone(req.lines);
    for (const [k, q] of Object.entries(claim.items as Record<string, number>)) {
      lines[k].claimed -= q;
      recalc(lines[k]);
    }

    const guards = lineGuards(claim.items, "claimed");
    const stockReturns: TxItem[] = Object.entries(claim.items as Record<string, number>).map(([k, q]) =>
      releaseStock(claim.collectionPointId, k, q, nowIso)
    );

    const { txItem: claimUpdateTx } = buildClaimReductionUpdate({
      claim,
      returnedItems: claim.items as Record<string, number>,
      reason,
      nowIso,
    });

    return {
      items: [
        claimUpdateTx,
        requestUpdate(req, lines, nowIso, guards, req.status === "CANCELLED"),
        ...stockReturns,
        {
          Update: {
            TableName: process.env.TABLE_NAME!,
            Key: keys.volunteer(claim.volunteerId),
            UpdateExpression: "ADD remainingCapacity :t, activeClaims :neg SET updatedAt = :now",
            ConditionExpression: "activeClaims >= :one",
            ExpressionAttributeValues: { ":t": claim.totalUnits, ":neg": -1, ":one": 1, ":now": nowIso },
          },
        },
      ],
      retryIndices: [1],
      failureMap: { 0: "CLAIM_STATE_CHANGED", 1: "REQUEST_VERSION_CONFLICT" },
      result: { claimId, status: "CANCELLED", cancelReason: reason },
    };
  });

  await deleteClaimTimeout(claimId);
  return res;
}