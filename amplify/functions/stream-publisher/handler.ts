import { unmarshall } from "@aws-sdk/util-dynamodb";
import { publishAppSyncEvent } from "../../shared/appsync-signer";
import {
  INITIAL_PICKUP_RADIUS_KM,
  MAX_PICKUP_RADIUS_KM,
} from "../../shared/escalation";
import {
  deletePickupRadiusExpansion,
  schedulePickupRadiusExpansion,
} from "../../shared/scheduler";

export const handler = async (ev: { Records: any[] }) => {
  for (const r of ev.Records) {
    const img = r.dynamodb?.NewImage || r.dynamodb?.OldImage;
    if (!img) continue;
    const item = unmarshall(img);
    const oldItem = r.dynamodb?.OldImage ? unmarshall(r.dynamodb.OldImage) : null;
    const { otp: _removedOtp, ...safeItem } = item;
    const payload = { eventName: r.eventName, entityType: item.entityType, item: safeItem };

    const channels = new Set<string>();
    const tasks: Promise<void>[] = [];
    const otpChanged = Boolean(
      item.otp?.code &&
        (item.otp.code !== oldItem?.otp?.code ||
          item.otp.resendCount !== oldItem?.otp?.resendCount)
    );

    if (item.entityType === "Stock") {
      channels.add(`cp:${item.collectionPointId}:stock`);
    }

    if (item.entityType === "ShelterRequest") {
      channels.add(`shelter:${item.shelterId}:requests`);
      channels.add(`req:${item.requestId}`);
      if (item.geohash5) channels.add(`geo:${item.geohash5}:open`);
    }

    if (item.entityType === "PickupRequest") {
      if (item.donorId) channels.add(`donor:${item.donorId}:pickups`);
      if (item.pickupId) channels.add(`pickup:${item.pickupId}`);
      if (item.geohash5) channels.add(`geo:${item.geohash5}:open`);
      if (item.volunteerId) channels.add(`vol:${item.volunteerId}:tasks`);
      if (oldItem?.volunteerId && oldItem.volunteerId !== item.volunteerId) {
        channels.add(`vol:${oldItem.volunteerId}:tasks`);
      }
      if (item.collectionPointId) channels.add(`admin:${item.collectionPointId}:queue`);

      if (item.pickupId && item.donorId) {
        if (r.eventName === "REMOVE") {
          tasks.push(deletePickupRadiusExpansion(item.pickupId));
        } else {
          const nowActiveOpen = item.status === "OPEN" && item.isActivate === true;
          const wasActiveOpen =
            oldItem?.status === "OPEN" && oldItem?.isActivate === true;
          const curRadius =
            typeof item.searchRadiusKm === "number"
              ? item.searchRadiusKm
              : INITIAL_PICKUP_RADIUS_KM;
          const notExpired =
            !item.slotEndAt || Date.parse(item.slotEndAt) > Date.now();

          if (
            nowActiveOpen &&
            !wasActiveOpen &&
            curRadius < MAX_PICKUP_RADIUS_KM &&
            notExpired
          ) {
            tasks.push(schedulePickupRadiusExpansion(item.pickupId, item.donorId));
          } else if (
            wasActiveOpen &&
            (!nowActiveOpen || curRadius >= MAX_PICKUP_RADIUS_KM || !notExpired)
          ) {
            tasks.push(deletePickupRadiusExpansion(item.pickupId));
          }
        }
      }

      if (otpChanged) {
        tasks.push(
          publishAppSyncEvent(`donor:${item.donorId}:otp`, {
            eventName: "OTP_NOTIFICATION",
            purpose: "PICKUP",
            refId: item.pickupId,
            otp: item.otp.code,
            expiresAt: item.otp.expiresAt,
          })
        );
      }
    }

    if (item.entityType === "Claim") {
      channels.add(`claim:${item.claimId}`);
      channels.add(`vol:${item.volunteerId}:tasks`);
      channels.add(`shelter:${item.shelterId}:requests`);
      channels.add(`req:${item.requestId}`);
      channels.add(`admin:${item.collectionPointId}:queue`);

      if (otpChanged) {
        tasks.push(
          publishAppSyncEvent(`shelter:${item.shelterId}:otp`, {
            eventName: "OTP_NOTIFICATION",
            purpose: "DELIVERY",
            refId: item.claimId,
            otp: item.otp.code,
            expiresAt: item.otp.expiresAt,
          })
        );
      }
    }

    for (const ch of channels) tasks.push(publishAppSyncEvent(ch, payload));
    await Promise.all(tasks);
  }
};
