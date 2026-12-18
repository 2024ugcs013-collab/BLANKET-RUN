import { releaseClaim } from "../../shared/releaseClaim";

export const handler = async (ev: { claimId: string }) => {
  try {
    return await releaseClaim({ claimId: ev.claimId, reason: "TIMEOUT" });
  } catch (err: any) {
    if (err.code === "CLAIM_NOT_FOUND" || err.code === "CLAIM_NOT_RELEASABLE") return { skipped: true };
    throw err;
  }
};