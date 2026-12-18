import { assertGroup } from "../../shared/auth";
import { releaseClaim } from "../../shared/releaseClaim";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (ev: AppSyncEvent<{ claimId: string }>) => {
  const vol = assertGroup(ev, "Volunteer");
  return releaseClaim({ claimId: ev.arguments.claimId, reason: "VOLUNTEER_CANCEL", actorVolunteerId: vol });
};