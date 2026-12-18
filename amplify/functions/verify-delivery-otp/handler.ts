import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getClaim, getRequest } from "../../shared/queries";
import {
  TABLE,
  readIdem,
  idemPut,
  lineGuards,
  requestUpdate,
  dispatchStock,
  recalc,
  transactWithRetry,
  DomainError,
} from "../../shared/lib";
import { AppSyncEvent } from "../../shared/types";

const OP = "VERIFY_DELIVERY";

export const handler = async (ev: AppSyncEvent<{ claimId: string; otp: string; idempotencyKey: string }>) => {
  const sub = assertGroup(ev, "Volunteer");
  const { claimId, otp, idempotencyKey } = ev.arguments;
  if (await readIdem(OP, idempotencyKey)) return { claimId, status: "DELIVERED", replayed: true };

  const claim = await getClaim(claimId);
  if (claim.volunteerId !== sub || claim.status !== "PICKED_UP") throw new DomainError("INVALID_CLAIM_STATE");

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  return transactWithRetry(async () => {
    const req = await getRequest(claim.shelterId, claim.requestId);
    if (!req.otp || req.otp !== otp) throw new DomainError("OTP_MISMATCH");

    const lines = structuredClone(req.lines);
    for (const [k, q] of Object.entries(claim.items as Record<string, number>)) {
      lines[k].claimed -= q;
      lines[k].delivered += q;
      recalc(lines[k]);
    }

    const guards = lineGuards(claim.items, "claimed");
    const stockTxs = Object.entries(claim.items as Record<string, number>).map(([k, q]) =>
      dispatchStock(claim.collectionPointId, k, q, nowIso)
    );

    const adminLog = {
      ...keys.adminLog(nowIso, claimId),
      entityType: "AdminLog",
      claimId,
      requestId: claim.requestId,
      shelterId: claim.shelterId,
      shelterName: claim.snapshot?.shelterName || "",
      volunteerId: sub,
      collectionPointId: claim.collectionPointId,
      items: claim.items,
      totalUnits: claim.totalUnits,
      deliveredAt: nowIso,
      GSI1PK: `VOL#${sub}`,
      GSI1SK: `LOG#${nowIso}#${claimId}`,
      GSI2PK: `SHELTER#${claim.shelterId}`,
      GSI2SK: `LOG#${nowIso}#${claimId}`,
    };

    return {
      items: [
        idemPut(OP, idempotencyKey, claimId, nowMs),
        {
          Delete: {
            TableName: TABLE,
            Key: keys.claim(claimId),
            ConditionExpression: "#status = :p AND volunteerId = :vol",
            ExpressionAttributeNames: { "#status": "status" },
            ExpressionAttributeValues: { ":p": "PICKED_UP", ":vol": sub },
          },
        },
        requestUpdate(req, lines, nowIso, guards, req.status === "CANCELLED"),
        ...stockTxs,
        {
          Update: {
            TableName: TABLE,
            Key: keys.volunteer(sub),
            UpdateExpression: "ADD remainingCapacity :t, activeClaims :neg SET updatedAt = :now",
            ExpressionAttributeValues: { ":t": claim.totalUnits, ":neg": -1, ":now": nowIso },
          },
        },
        { Put: { TableName: TABLE, Item: adminLog, ConditionExpression: "attribute_not_exists(PK)" } },
      ],
      idemIndex: 0,
      retryIndices: [2],
      failureMap: { 1: "CLAIM_ALREADY_COMPLETED", 2: "REQUEST_VERSION_CONFLICT" },
      result: { claimId, status: "DELIVERED", adminLog },
      replay: async () => ({ claimId, status: "DELIVERED", adminLog }),
    };
  });
};