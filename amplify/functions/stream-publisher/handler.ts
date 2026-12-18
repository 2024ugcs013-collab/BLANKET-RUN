import { unmarshall } from "@aws-sdk/util-dynamodb";
import { publishAppSyncEvent } from "../../shared/appsync-signer";

export const handler = async (ev: { Records: any[] }) => {
  for (const r of ev.Records) {
    const img = r.dynamodb?.NewImage || r.dynamodb?.OldImage;
    if (!img) continue;
    const item = unmarshall(img);
    const payload = { eventName: r.eventName, entityType: item.entityType, item: { ...item, otp: undefined } };

    const channels: string[] = [];
    if (item.entityType === "Stock") channels.push(`cp:${item.collectionPointId}:stock`);
    if (item.entityType === "ShelterRequest") {
      channels.push(`shelter:${item.shelterId}:requests`);
      if (item.geohash5) channels.push(`geo:${item.geohash5}:open`);
    }
    if (item.entityType === "PickupRequest") {
      if (item.geohash5) channels.push(`geo:${item.geohash5}:open`);
      if (item.volunteerId) channels.push(`vol:${item.volunteerId}:tasks`);
      if (item.collectionPointId) channels.push(`admin:${item.collectionPointId}:queue`);
    }
    if (item.entityType === "Claim") {
      channels.push(`vol:${item.volunteerId}:tasks`, `shelter:${item.shelterId}:requests`, `admin:${item.collectionPointId}:queue`);
    }

    await Promise.all(channels.map((ch) => publishAppSyncEvent(ch, payload)));
  }
};