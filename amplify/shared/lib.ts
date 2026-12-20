import { DynamoDBClient, TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  TransactWriteCommand,
  TransactWriteCommandInput,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { keys } from "./keys";
import { ITEM_TYPES, Line, Lines } from "./types";

export const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});
export const TABLE = process.env.TABLE_NAME!;
export type TxItem = NonNullable<TransactWriteCommandInput["TransactItems"]>[number];

export class DomainError extends Error {
  constructor(public code: string, msg?: string) {
    super(msg ?? code);
  }
}

export const sum = (q: Record<string, number>) => Object.values(q).reduce((a, b) => a + b, 0);

export const recalc = (l: Line) => {
  l.remaining = Math.max(0, l.requested - l.claimed - l.delivered);
  return l;
};

export interface ShelterNeedMap {
  jackets: number;
  sweaters: number;
  blanket: number;
  "socks(pairs)": number;
}

export function buildNeedMap(lines: Lines, cancelled = false): ShelterNeedMap {
  if (cancelled) {
    return { jackets: 0, sweaters: 0, blanket: 0, "socks(pairs)": 0 };
  }
  return {
    jackets: lines.JACKET?.remaining ?? 0,
    sweaters: lines.SWEATER?.remaining ?? 0,
    blanket: lines.BLANKET?.remaining ?? 0,
    "socks(pairs)": lines.SOCKS?.remaining ?? 0,
  };
}

export function derive(lines: Lines, cancelled = false) {
  let rem = 0;
  let claimed = 0;
  let over = false;
  for (const l of Object.values(lines)) {
    rem += l.remaining;
    claimed += l.claimed;
    if (l.claimed + l.delivered > l.requested) over = true;
  }
  let status: string;
  if (cancelled) status = "CANCELLED";
  else if (rem === 0) status = claimed === 0 ? "FULFILLED" : over ? "REDUCED_OVERCLAIMED" : "FULLY_CLAIMED";
  else status = claimed > 0 || Object.values(lines).some((l) => l.delivered > 0) ? "PARTIALLY_CLAIMED" : "OPEN";
  return { status, remainingTotal: cancelled ? 0 : rem };
}

export const idempotencyTtl = (nowMs: number) => Math.floor(nowMs / 1000) + 86400;

export async function readIdem(op: string, key: string) {
  const { Item } = await ddb.send(
    new GetCommand({ TableName: TABLE, Key: keys.idemp(op, key), ConsistentRead: true })
  );
  return Item && Item.ttl > Math.floor(Date.now() / 1000) ? Item : undefined;
}

export function idemPut(op: string, key: string, resourceId: string, nowMs: number): TxItem {
  return {
    Put: {
      TableName: TABLE,
      Item: {
        ...keys.idemp(op, key),
        entityType: "IdempotencyRecord",
        operation: op,
        resourceId,
        createdAt: new Date(nowMs).toISOString(),
        ttl: idempotencyTtl(nowMs),
      },
      ConditionExpression: "attribute_not_exists(PK) OR #ttl <= :nowSec",
      ExpressionAttributeNames: { "#ttl": "ttl" },
      ExpressionAttributeValues: { ":nowSec": Math.floor(nowMs / 1000) },
      ReturnValuesOnConditionCheckFailure: "ALL_OLD",
    },
  };
}

export function lineGuards(qty: Record<string, number>, field: "remaining" | "claimed") {
  const names: Record<string, string> = { "#lines": "lines", "#f": field };
  const values: Record<string, number> = {};
  const parts = Object.entries(qty).map(([k, q], i) => {
    names[`#k${i}`] = k;
    values[`:q${i}`] = q;
    return `#lines.#k${i}.#f >= :q${i}`;
  });
  return { expr: parts.join(" AND "), names, values };
}

export function requestUpdate(
  req: any,
  lines: Lines,
  nowIso: string,
  extra: { expr?: string; names?: Record<string, string>; values?: Record<string, unknown> } = {},
  cancelled = false
): TxItem {
  const { status, remainingTotal } = derive(lines, cancelled);
  const need = buildNeedMap(lines, cancelled);
  const open = remainingTotal > 0 && (status === "OPEN" || status === "PARTIALLY_CLAIMED");
  const names: Record<string, string> = {
    "#lines": "lines",
    "#need": "need",
    "#status": "status",
    "#v": "version",
    ...extra.names,
  };
  const values: Record<string, unknown> = {
    ":lines": lines,
    ":need": need,
    ":rt": remainingTotal,
    ":st": status,
    ":v": req.version,
    ":next": req.version + 1,
    ":now": nowIso,
    ":g2": `REQ#${status}#${req.urgency}#${req.createdAt}#${req.requestId}`,
    ...extra.values,
  };
  let expr = "SET #lines = :lines, #need = :need, remainingTotal = :rt, #status = :st, #v = :next, updatedAt = :now, GSI2SK = :g2";
  if (open) {
    values[":g4pk"] = `GEO#${req.geohash5}`;
    values[":g4sk"] = `REQ#${req.urgency}#${req.requestId}`;
    expr += ", GSI4PK = :g4pk, GSI4SK = :g4sk";
  } else {
    expr += " REMOVE GSI4PK, GSI4SK";
  }
  return {
    Update: {
      TableName: TABLE,
      Key: keys.request(req.shelterId, req.requestId),
      UpdateExpression: expr,
      ConditionExpression: extra.expr ? `#v = :v AND ${extra.expr}` : "#v = :v",
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValuesOnConditionCheckFailure: "ALL_OLD",
    },
  };
}

export async function ensureCollectionPointStockItems(cpId: string, now: string): Promise<void> {
  await Promise.all(
    ITEM_TYPES.map((itemType) =>
      ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: keys.stock(cpId, itemType),
          UpdateExpression:
            "SET entityType = if_not_exists(entityType, :et), collectionPointId = if_not_exists(collectionPointId, :cp), itemType = if_not_exists(itemType, :it), totalReceived = if_not_exists(totalReceived, :zero), availableQuantity = if_not_exists(availableQuantity, :zero), reservedQuantity = if_not_exists(reservedQuantity, :zero), dispatchedQuantity = if_not_exists(dispatchedQuantity, :zero), updatedAt = if_not_exists(updatedAt, :now)",
          ExpressionAttributeValues: {
            ":et": "Stock",
            ":cp": cpId,
            ":it": itemType,
            ":zero": 0,
            ":now": now,
          },
        })
      )
    )
  );
}

export const receiveStock = (cpId: string, item: string, qty: number, now: string): TxItem => ({
  Update: {
    TableName: TABLE,
    Key: keys.stock(cpId, item),
    UpdateExpression:
      "SET entityType = :et, collectionPointId = :cp, itemType = :it, updatedAt = :now, reservedQuantity = if_not_exists(reservedQuantity, :zero), dispatchedQuantity = if_not_exists(dispatchedQuantity, :zero) ADD totalReceived :q, availableQuantity :q",
    ExpressionAttributeValues: {
      ":et": "Stock",
      ":cp": cpId,
      ":it": item,
      ":zero": 0,
      ":q": qty,
      ":now": now,
    },
  },
});

export const reserveStock = (cpId: string, item: string, qty: number, now: string): TxItem => ({
  Update: {
    TableName: TABLE,
    Key: keys.stock(cpId, item),
    UpdateExpression: "ADD availableQuantity :neg, reservedQuantity :q SET updatedAt = :now",
    ConditionExpression: "availableQuantity >= :q",
    ExpressionAttributeValues: { ":neg": -qty, ":q": qty, ":now": now },
  },
});

export const releaseStock = (cpId: string, item: string, qty: number, now: string): TxItem => ({
  Update: {
    TableName: TABLE,
    Key: keys.stock(cpId, item),
    UpdateExpression: "ADD reservedQuantity :neg, availableQuantity :q SET updatedAt = :now",
    ConditionExpression: "reservedQuantity >= :q",
    ExpressionAttributeValues: { ":neg": -qty, ":q": qty, ":now": now },
  },
});

export const dispatchStock = (cpId: string, item: string, qty: number, now: string): TxItem => ({
  Update: {
    TableName: TABLE,
    Key: keys.stock(cpId, item),
    UpdateExpression: "ADD reservedQuantity :neg, dispatchedQuantity :q SET updatedAt = :now",
    ConditionExpression: "reservedQuantity >= :q",
    ExpressionAttributeValues: { ":neg": -qty, ":q": qty, ":now": now },
  },
});

export async function transactWithRetry<T>(
  build: () => Promise<{
    items: TxItem[];
    idemIndex?: number;
    retryIndices?: number[];
    failureMap: Record<number, string>;
    result: T;
    replay?: () => Promise<T>;
  }>,
  maxRetries = 3
): Promise<T> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const plan = await build();
    try {
      await ddb.send(new TransactWriteCommand({ TransactItems: plan.items }));
      return plan.result;
    } catch (err: any) {
      if (!(err instanceof TransactionCanceledException) || !err.CancellationReasons) throw err;
      const reasons = err.CancellationReasons;
      if (plan.idemIndex !== undefined && reasons[plan.idemIndex]?.Code === "ConditionalCheckFailed" && plan.replay) {
        return plan.replay();
      }
      const canRetry = plan.retryIndices?.some((i) => reasons[i]?.Code === "ConditionalCheckFailed");
      if (canRetry && attempt < maxRetries) continue;
      for (let i = 0; i < reasons.length; i++) {
        if (reasons[i]?.Code === "ConditionalCheckFailed") {
          throw new DomainError(plan.failureMap[i] || `TX_CONDITION_FAILED_${i}`);
        }
      }
      throw err;
    }
  }
  throw new DomainError("CONCURRENCY_RETRY_EXHAUSTED");
}