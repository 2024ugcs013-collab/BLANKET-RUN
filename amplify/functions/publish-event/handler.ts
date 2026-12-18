import type { AppSyncEvent } from "../../shared/types";

/** Passes through AppSync mutation arguments so IAM-authorized stream events trigger onEvent subscriptions. */
export const handler = async (ev: AppSyncEvent<{ channel: string; payload: string }>) => {
  return {
    channel: ev.arguments.channel,
    payload: ev.arguments.payload,
  };
};
