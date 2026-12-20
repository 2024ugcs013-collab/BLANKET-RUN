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
  const hasVersion = typeof c.version === "number";
  const nextVer = hasVersion ? c.version + 1 : 1;
  const verCond = hasVersion ? "#v = :v" : "attribute_not_exists(#v)";

  try {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: keys.claim(claimId),
        UpdateExpression:
          "SET #status = :p, pickedUpAt = :now, #v = :nextV, updatedAt = :now, GSI1SK = :s, GSI2SK = :s, GSI3SK = :s REMOVE GSI4PK, GSI4SK",
        ConditionExpression: `#status = :c AND ${verCond}`,
        ExpressionAttributeNames: { "#status": "status", "#v": "version" },
        ExpressionAttributeValues: {
          ":p": "PICKED_UP",
          ":c": "CLAIMED",
          ...(hasVersion ? { ":v": c.version } : {}),
          ":nextV": nextVer,
          ":now": now,
          ":s": sk,
        },
      })
    );
  } catch (err: any) {
    if (err?.name === "ConditionalCheckFailedException") {
      throw new DomainError("CLAIM_STATE_CHANGED");
    }
    throw err;
  }

  await deleteClaimTimeout(claimId);
  return { claimId, status: "PICKED_UP" };
};