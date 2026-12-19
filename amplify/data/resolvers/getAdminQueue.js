import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const hasPrefix = Boolean(ctx.args.prefix);
  return {
    operation: "Query",
    index: "GSI4_Geo",
    query: {
      expression: hasPrefix
        ? "GSI4PK = :pk AND begins_with(GSI4SK, :sk)"
        : "GSI4PK = :pk",
      expressionValues: util.dynamodb.toMapValues(
        hasPrefix
          ? { ":pk": `CPQ#${ctx.args.collectionPointId}`, ":sk": ctx.args.prefix }
          : { ":pk": `CPQ#${ctx.args.collectionPointId}` }
      ),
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
