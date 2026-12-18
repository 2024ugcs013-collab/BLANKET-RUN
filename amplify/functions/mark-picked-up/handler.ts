import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getClaim } from "../../shared/queries";
import { ddb, TABLE, DomainError } from "../../shared/lib";
import { deleteClaimTimeout } from "../../shared/scheduler";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (ev: AppSyncEvent<{ claimId: string }>) => {
  const sub = assertGroup(ev, ["Volunteer", "Admin"]);
  const isAdmin = (ev.identity.groups || []).includes("Admin");
  const { claimId } = ev.arguments;
  const c = await getClaim(claimId);
  if (!isAdmin && c.volunteerId !== sub) throw new DomainError("FORBIDDEN_OWNER");

  const now = new Date().toISOString();
  const sk = `CLAIM#PICKED_UP#${c.createdAt}#${claimId}`;

  await ddb.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: keys.claim(claimId),
      UpdateExpression:
        "SET #status = :p, pickedUpAt = :now, updatedAt = :now, GSI1SK = :s, GSI2SK = :s, GSI3SK = :s REMOVE GSI4PK, GSI4SK",
      ConditionExpression: "#status = :c",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: { ":p": "PICKED_UP", ":c": "CLAIMED", ":now": now, ":s": sk },
    })
  );

  await deleteClaimTimeout(claimId);
  return { claimId, status: "PICKED_UP" };
};