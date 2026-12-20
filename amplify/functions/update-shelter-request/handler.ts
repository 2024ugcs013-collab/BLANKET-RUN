import { DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getRequest, queryActiveClaimsForRequest } from "../../shared/queries";
import {
  ddb,
  DomainError,
  idemPut,
  readIdem,
  recalc,
  releaseStock,
  requestUpdate,
  TABLE,
  transactWithRetry,
  TxItem,
} from "../../shared/lib";
import { buildClaimReductionUpdate } from "../../shared/releaseClaim";
import { deleteClaimTimeout } from "../../shared/scheduler";
import { ITEM_TYPES, parseItemsJson } from "../../shared/validation";
import { AppSyncEvent } from "../../shared/types";

const OP = "UPDATE_REQUEST";

export const handler = async (
  ev: AppSyncEvent<{
    requestId: string;
    requestedItems?: Record<string, number> | string;
    cancel?: boolean;
    idempotencyKey?: string;
  }>
) => {
  const shelterId = assertGroup(ev, "Shelter");
  const {
    requestId,
    requestedItems: rawRequestedItems,
    cancel = false,
    idempotencyKey,
  } = ev.arguments;
  const targets = cancel ? {} : parseItemsJson(rawRequestedItems);

  if (idempotencyKey) {
    const existing = await readIdem(OP, idempotencyKey);
    if (existing) {
      const current = await getRequest(shelterId, requestId);
      return {
        requestId,
        lines: current.lines,
        cancelled: current.status === "CANCELLED",
      };
    }
  }

  let cancelledPickedUpOrClaimedIds: string[] = [];

  const result = await transactWithRetry(async () => {
    const fresh = await getRequest(shelterId, requestId);
    if (fresh.status === "CANCELLED" || fresh.status === "FULFILLED") {
      throw new DomainError("REQUEST_NOT_OPEN");
    }

    const activeClaims = await queryActiveClaimsForRequest(requestId);
    const hasPickedUp = activeClaims.some((c) => c.status === "PICKED_UP");

    const allKeys = Array.from(
      new Set([...ITEM_TYPES, ...Object.keys(fresh.lines || {}), ...Object.keys(targets)])
    );

    if (!cancel && hasPickedUp) {
      for (const k of allKeys) {
        const prevRequested = fresh.lines?.[k]?.requested ?? 0;
        const nextRequested = targets[k] ?? 0;
        if (nextRequested > prevRequested) {
          throw new DomainError("CANNOT_INCREASE_AFTER_PICKUP");
        }
      }
    }

    const needToReturn: Record<string, number> = {};
    const remainingReturn: Record<string, number> = {};
    for (const k of allKeys) {
      const cur = fresh.lines?.[k] || {
        requested: 0,
        claimed: 0,
        delivered: 0,
        remaining: 0,
      };
      const nextTarget = cancel ? 0 : (targets[k] ?? 0);
      const excess = cancel
        ? cur.claimed
        : Math.max(0, cur.claimed + cur.delivered - nextTarget);
      const capped = Math.min(cur.claimed, excess);
      needToReturn[k] = capped;
      remainingReturn[k] = capped;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const claimTxs: TxItem[] = [];
    const cancelledIds: string[] = [];
    const stockAgg = new Map<string, { cpId: string; itemType: string; qty: number }>();
    const volAgg = new Map<
      string,
      { volunteerId: string; remainingDelta: number; activeClaimsDelta: number }
    >();

    for (const claim of activeClaims) {
      const returnedForClaim: Record<string, number> = {};
      for (const [k, qty] of Object.entries((claim.items || {}) as Record<string, number>)) {
        const rem = remainingReturn[k] ?? 0;
        if (rem > 0 && qty > 0) {
          const take = Math.min(qty, rem);
          returnedForClaim[k] = take;
          remainingReturn[k] = rem - take;
        }
      }

      if (Object.keys(returnedForClaim).length === 0) continue;

      const { txItem, cancelled, returnedTotal } = buildClaimReductionUpdate({
        claim,
        returnedItems: returnedForClaim,
        reason: "SHELTER_REDUCED",
        nowIso,
      });
      claimTxs.push(txItem);
      if (cancelled) cancelledIds.push(claim.claimId);

      for (const [k, q] of Object.entries(returnedForClaim)) {
        const sKey = `${claim.collectionPointId}#${k}`;
        const prevStock = stockAgg.get(sKey) || {
          cpId: claim.collectionPointId,
          itemType: k,
          qty: 0,
        };
        prevStock.qty += q;
        stockAgg.set(sKey, prevStock);
      }

      const prevVol = volAgg.get(claim.volunteerId) || {
        volunteerId: claim.volunteerId,
        remainingDelta: 0,
        activeClaimsDelta: 0,
      };
      prevVol.remainingDelta += returnedTotal;
      if (cancelled) prevVol.activeClaimsDelta -= 1;
      volAgg.set(claim.volunteerId, prevVol);
    }

    const lines = structuredClone(fresh.lines || {});
    for (const k of allKeys) {
      const prev = lines[k] || { requested: 0, claimed: 0, delivered: 0, remaining: 0 };
      const returnedForItem = needToReturn[k] - (remainingReturn[k] ?? 0);
      const nextClaimed = Math.max(0, prev.claimed - returnedForItem);
      const curLine = {
        requested: cancel ? prev.requested : (targets[k] ?? 0),
        claimed: nextClaimed,
        delivered: prev.delivered,
        remaining: 0,
      };
      if (!cancel) recalc(curLine);
      lines[k] = curLine;
    }

    const stockTxs: TxItem[] = Array.from(stockAgg.values()).map((s) =>
      releaseStock(s.cpId, s.itemType, s.qty, nowIso)
    );

    const volTxs: TxItem[] = Array.from(volAgg.values()).map((v) => {
      const absActive = Math.abs(v.activeClaimsDelta);
      return {
        Update: {
          TableName: TABLE,
          Key: keys.volunteer(v.volunteerId),
          UpdateExpression:
            v.activeClaimsDelta < 0
              ? "ADD remainingCapacity :rem, activeClaims :act SET updatedAt = :now"
              : "ADD remainingCapacity :rem SET updatedAt = :now",
          ...(v.activeClaimsDelta < 0
            ? { ConditionExpression: "activeClaims >= :absAct" }
            : {}),
          ExpressionAttributeValues: {
            ":rem": v.remainingDelta,
            ...(v.activeClaimsDelta < 0
              ? { ":act": v.activeClaimsDelta, ":absAct": absActive }
              : {}),
            ":now": nowIso,
          },
        },
      };
    });

    const items: TxItem[] = [];
    let idemIndex: number | undefined;
    if (idempotencyKey) {
      idemIndex = 0;
      items.push(idemPut(OP, idempotencyKey, requestId, nowMs));
    }

    const reqIndex = items.length;
    items.push(requestUpdate(fresh, lines, nowIso, {}, cancel));

    const retryIndices: number[] = [reqIndex];
    const failureMap: Record<number, string> = {
      [reqIndex]: "REQUEST_VERSION_CONFLICT",
    };

    for (const cTx of claimTxs) {
      const idx = items.length;
      items.push(cTx);
      retryIndices.push(idx);
      failureMap[idx] = "CLAIM_STATE_CHANGED";
    }
    for (const sTx of stockTxs) {
      const idx = items.length;
      items.push(sTx);
      retryIndices.push(idx);
      failureMap[idx] = "INSUFFICIENT_STOCK";
    }
    for (const vTx of volTxs) {
      const idx = items.length;
      items.push(vTx);
      retryIndices.push(idx);
      failureMap[idx] = "CLAIM_STATE_CHANGED";
    }

    cancelledPickedUpOrClaimedIds = cancelledIds;

    return {
      items,
      idemIndex,
      retryIndices,
      failureMap,
      result: { requestId, lines, cancelled: cancel },
      replay: async () => {
        const current = await getRequest(shelterId, requestId);
        return {
          requestId,
          lines: current.lines,
          cancelled: current.status === "CANCELLED",
        };
      },
    };
  });

  if (cancelledPickedUpOrClaimedIds.length > 0) {
    await Promise.all([
      ...cancelledPickedUpOrClaimedIds.map((cid) => deleteClaimTimeout(cid)),
      ...cancelledPickedUpOrClaimedIds.map((cid) =>
        ddb
          .send(new DeleteCommand({ TableName: TABLE, Key: keys.notif(shelterId, cid) }))
          .catch(() => undefined)
      ),
    ]);
  }

  return result;
};
