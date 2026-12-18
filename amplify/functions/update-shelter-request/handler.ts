import { assertGroup } from "../../shared/auth";
import { getRequest, queryClaimIds } from "../../shared/queries";
import { recalc, requestUpdate, transactWithRetry } from "../../shared/lib";
import { releaseClaim } from "../../shared/releaseClaim";
import { validateItems } from "../../shared/validation";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (
  ev: AppSyncEvent<{ requestId: string; requestedItems?: Record<string, number>; cancel?: boolean }>
) => {
  const shelterId = assertGroup(ev, "Shelter");
  const { requestId, requestedItems, cancel = false } = ev.arguments;
  if (!cancel && requestedItems) validateItems(requestedItems);

  const req = await getRequest(shelterId, requestId);
  const targets = cancel ? {} : requestedItems!;

  const claimedIds = await queryClaimIds(requestId, "CLAIMED");
  for (const claimId of claimedIds) {
    const fresh = await getRequest(shelterId, requestId);
    const needsRelease =
      cancel ||
      Object.entries(fresh.lines as Record<string, any>).some(
        ([k, l]) => l.claimed + l.delivered > (targets[k] ?? 0)
      );
    if (!needsRelease) break;
    try {
      await releaseClaim({ claimId, reason: "SHELTER_REDUCED" });
    } catch {}
  }

  return transactWithRetry(async () => {
    const fresh = await getRequest(shelterId, requestId);
    const lines = structuredClone(fresh.lines);
    if (!cancel) {
      for (const k of new Set([...Object.keys(lines), ...Object.keys(targets)])) {
        const cur = lines[k] || { requested: 0, claimed: 0, delivered: 0, remaining: 0 };
        cur.requested = targets[k] ?? 0;
        recalc(cur);
        lines[k] = cur;
      }
    }
    const nowIso = new Date().toISOString();
    return {
      items: [requestUpdate(fresh, lines, nowIso, {}, cancel)],
      retryIndices: [0],
      failureMap: { 0: "REQUEST_VERSION_CONFLICT" },
      result: { requestId, lines, cancelled: cancel },
    };
  });
};