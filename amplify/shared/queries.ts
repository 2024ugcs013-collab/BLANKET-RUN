import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE, DomainError } from "./lib";
import { keys } from "./keys";

async function mustGet(key: Record<string, string>, code: string) {
  const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: key, ConsistentRead: true }));
  if (!Item) throw new DomainError(code);
  return Item;
}

export const getPickup = (donorId: string, pickupId: string) => mustGet(keys.pickup(donorId, pickupId), "PICKUP_NOT_FOUND");
export const getClaim = (claimId: string) => mustGet(keys.claim(claimId), "CLAIM_NOT_FOUND");
export const getRequest = (shelterId: string, reqId: string) => mustGet(keys.request(shelterId, reqId), "REQUEST_NOT_FOUND");
export const getVolunteer = (volId: string) => mustGet(keys.volunteer(volId), "VOLUNTEER_NOT_FOUND");
export const getStock = (cpId: string, item: string) => mustGet(keys.stock(cpId, item), "STOCK_NOT_FOUND");

export async function getCollectionPointOptional(cpId: string) {
  const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: keys.cp(cpId) }));
  return Item ?? null;
}

export async function queryClaimIds(requestId: string, status = "CLAIMED"): Promise<string[]> {
  const { Items } = await ddb.send(
    new QueryCommand({
      TableName: TABLE,
      IndexName: "GSI3_Ref",
      KeyConditionExpression: "GSI3PK = :pk AND begins_with(GSI3SK, :sk)",
      ExpressionAttributeValues: { ":pk": `REQ#${requestId}`, ":sk": `CLAIM#${status}#` },
      ScanIndexForward: false,
    })
  );
  return (Items || []).map((i) => i.claimId);
}

export async function queryActiveClaimsForRequest(
  requestId: string
): Promise<Record<string, any>[]> {
  const claims: Record<string, any>[] = [];
  let exclusiveStartKey: Record<string, any> | undefined;

  do {
    const page = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: "GSI3_Ref",
        KeyConditionExpression: "GSI3PK = :pk AND begins_with(GSI3SK, :sk)",
        ExpressionAttributeValues: { ":pk": `REQ#${requestId}`, ":sk": "CLAIM#" },
        ScanIndexForward: false,
        ExclusiveStartKey: exclusiveStartKey,
      })
    );
    for (const item of page.Items || []) {
      if (item.status === "CLAIMED" || item.status === "PICKED_UP") {
        claims.push(item);
      }
    }
    exclusiveStartKey = page.LastEvaluatedKey;
  } while (exclusiveStartKey);

  // Release/trim un-picked-up CLAIMED holds before adjusting PICKED_UP runs in transit.
  return claims.sort((a, b) => {
    const rank = (s: string) => (s === "CLAIMED" ? 0 : 1);
    return rank(a.status) - rank(b.status);
  });
}