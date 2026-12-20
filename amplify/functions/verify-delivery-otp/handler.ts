import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getRequest } from "../../shared/queries";
import {
  TABLE,
  readIdem,
  idemPut,
  lineGuards,
  requestUpdate,
  dispatchStock,
  recalc,
  transactWithRetry,
} from "../../shared/lib";
import { checkInlineOtp } from "../../shared/otp";
import { AppSyncEvent } from "../../shared/types";

const OP = "VERIFY_DELIVERY";

export const handler = async (ev: AppSyncEvent<{ claimId: string; otp: string; idempotencyKey: string }>) => {
  const sub = assertGroup(ev, "Volunteer");
  const { claimId, otp, idempotencyKey } = ev.arguments;
  if (await readIdem(OP, idempotencyKey)) return { claimId, status: "VERIFIED", deleted: true, replayed: true };

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const claim = await checkInlineOtp(keys.claim(claimId), "DELIVERY", claimId, otp.trim(), sub, "PICKED_UP", nowMs);

  return transactWithRetry(async () => {
    const req = await getRequest(claim.shelterId, claim.requestId);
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
      logType: "DELIVERY_VERIFIED",
      status: "VERIFIED",
      refId: claimId,
      claimId,
      requestId: claim.requestId,
      shelterId: claim.shelterId,
      shelterName: claim.snapshot?.shelterName || "",
      volunteerId: sub,
      collectionPointId: claim.collectionPointId,
      collectionPointName: claim.snapshot?.collectionPointName || "",
      urgency: claim.snapshot?.urgency || "",
      items: claim.items,
      totalUnits: claim.totalUnits,
      otpVerified: true,
      ...(claim.createdAt ? { requestCreatedAt: claim.createdAt } : {}),
      ...(claim.pickedUpAt ? { pickedUpAt: claim.pickedUpAt } : {}),
      verifiedAt: nowIso,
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
        {
          Delete: {
            TableName: TABLE,
            Key: keys.notif(claim.shelterId, claimId),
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
      retryIndices: [3],
      failureMap: { 1: "CLAIM_ALREADY_COMPLETED", 3: "REQUEST_VERSION_CONFLICT" },
      result: { claimId, status: "VERIFIED", deleted: true, items: claim.items, adminLog },
      replay: async () => ({ claimId, status: "VERIFIED", deleted: true, items: claim.items, adminLog, replayed: true }),
    };
  });
};