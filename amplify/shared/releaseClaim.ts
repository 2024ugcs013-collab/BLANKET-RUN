import { keys } from "./keys";
import { getClaim, getRequest } from "./queries";
import { lineGuards, recalc, releaseStock, requestUpdate, transactWithRetry, DomainError, TxItem } from "./lib";
import { deleteClaimTimeout } from "./scheduler";

export async function releaseClaim(params: {
  claimId: string;
  reason: "VOLUNTEER_CANCEL" | "TIMEOUT" | "SHELTER_REDUCED";
  actorVolunteerId?: string;
}) {
  const { claimId, reason, actorVolunteerId } = params;
  const allowPickedUp = reason === "VOLUNTEER_CANCEL";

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

    const claimCond = allowPickedUp
      ? "(#status = :c OR #status = :p)"
      : "#status = :c";
    const claimVals: Record<string, unknown> = allowPickedUp
      ? { ":c": "CLAIMED", ":p": "PICKED_UP" }
      : { ":c": "CLAIMED" };

    const cancelledSk = `CLAIM#CANCELLED#${claim.createdAt}#${claimId}`;
    return {
      items: [
        {
          Update: {
            TableName: process.env.TABLE_NAME!,
            Key: keys.claim(claimId),
            UpdateExpression:
              "SET #status = :can, cancelReason = :reason, updatedAt = :now, GSI1SK = :s, GSI2SK = :s, GSI3SK = :s REMOVE GSI4PK, GSI4SK, otp",
            ConditionExpression: claimCond,
            ExpressionAttributeNames: { "#status": "status" },
            ExpressionAttributeValues: {
              ...claimVals,
              ":can": "CANCELLED",
              ":reason": reason,
              ":now": nowIso,
              ":s": cancelledSk,
            },
          },
        },
        requestUpdate(req, lines, nowIso, guards, req.status === "CANCELLED"),
        ...stockReturns,
        {
          Update: {
            TableName: process.env.TABLE_NAME!,
            Key: keys.volunteer(claim.volunteerId),
            UpdateExpression: "ADD remainingCapacity :t, activeClaims :neg SET updatedAt = :now",
            ExpressionAttributeValues: { ":t": claim.totalUnits, ":neg": -1, ":now": nowIso },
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