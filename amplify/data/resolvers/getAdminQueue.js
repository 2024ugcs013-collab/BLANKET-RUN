import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const prefix = ctx.args.prefix;
  if (typeof prefix === "string" && prefix.length > 0) {
    return {
      operation: "Query",
      index: "GSI4_Geo",
      query: {
        expression: "GSI4PK = :pk AND begins_with(GSI4SK, :sk)",
        expressionValues: util.dynamodb.toMapValues({
          ":pk": `CPQ#${ctx.args.collectionPointId}`,
          ":sk": prefix,
        }),
      },
      scanIndexForward: false,
    };
  }
  return {
    operation: "Query",
    index: "GSI4_Geo",
    query: {
      expression: "GSI4PK = :pk",
      expressionValues: util.dynamodb.toMapValues({
        ":pk": `CPQ#${ctx.args.collectionPointId}`,
      }),
    },
    scanIndexForward: false,
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const pickups = [];
  const claims = [];
  for (const item of ctx.result.items || []) {
    const { otp, ...safe } = item;
    if (safe.entityType === "PickupRequest") {
      pickups.push(safe);
    } else if (safe.entityType === "Claim") {
      claims.push(safe);
    }
  }
  return {
    collectionPointId: ctx.args.collectionPointId,
    pickups,
    claims,
  };
}
