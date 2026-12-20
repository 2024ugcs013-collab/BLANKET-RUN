import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getClaim, getRequest } from "../../shared/queries";
import {
  TABLE,
  DomainError,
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
  const initialClaim = await checkInlineOtp(keys.claim(claimId), "DELIVERY", claimId, otp, sub, "PICKED_UP", nowMs);
  let useInitial = true;

  return transactWithRetry(async () => {
    const claim = useInitial ? initialClaim : await getClaim(claimId);
    useInitial = false;

    if (claim.volunteerId !== sub || claim.status !== "PICKED_UP") {
      throw new DomainError("CLAIM_NOT_RELEASABLE");
    }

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

    const hasVersion = typeof claim.version === "number";
    const nextClaimVer = hasVersion ? claim.version + 1 : 1;
    const claimVerCond = hasVersion ? "#cv = :cv" : "attribute_not_exists(#cv)";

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
            UpdateExpression:
              "SET #status = :d, deliveredAt = :now, #cv = :nextCv, updatedAt = :now, GSI1SK = :s, GSI2SK = :s, GSI3SK = :s REMOVE GSI4PK, GSI4SK, otp",
            ConditionExpression: `#status = :p AND volunteerId = :vol AND ${claimVerCond}`,
            ExpressionAttributeNames: { "#status": "status", "#cv": "version" },
            ExpressionAttributeValues: {
              ":d": "DELIVERED",
              ":p": "PICKED_UP",
              ":vol": sub,
              ...(hasVersion ? { ":cv": claim.version } : {}),
              ":nextCv": nextClaimVer,
              ":now": nowIso,
              ":s": deliveredSk,
            },
          },
        },
        requestUpdate(req, lines, nowIso, guards, req.status === "CANCELLED"),
        ...stockTxs,
        {
          Update: {
            TableName: TABLE,
            Key: keys.volunteer(sub),
            UpdateExpression: "ADD activeClaims :neg SET updatedAt = :now",
            ExpressionAttributeValues: { ":neg": -1, ":now": nowIso },
          },
        },
        { Put: { TableName: TABLE, Item: adminLog, ConditionExpression: "attribute_not_exists(PK)" } },
      ],
      idemIndex: 0,
      retryIndices: [1, 2],
      failureMap: { 1: "CLAIM_ALREADY_COMPLETED", 2: "REQUEST_VERSION_CONFLICT" },
      result: { claimId, status: "DELIVERED", adminLog },
      replay: async () => ({ claimId, status: "DELIVERED", adminLog }),
    };
  });
};