import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const hasPrefix = Boolean(ctx.args.prefix);
  return {
    operation: "Query",
    index: "GSI2_Owner",
    query: {
      expression: hasPrefix
        ? "GSI2PK = :pk AND begins_with(GSI2SK, :sk)"
        : "GSI2PK = :pk",
      expressionValues: util.dynamodb.toMapValues(
        hasPrefix
          ? { ":pk": `SHELTER#${ctx.identity.sub}`, ":sk": ctx.args.prefix }
          : { ":pk": `SHELTER#${ctx.identity.sub}` }
      ),
    },
    scanIndexForward: false,
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const requests = [];
  const claims = [];
  for (const item of ctx.result.items || []) {
    const { otp, ...safe } = item;
    if (safe.entityType === "ShelterRequest") {
      requests.push(safe);
    } else if (safe.entityType === "Claim") {
      claims.push(safe);
    }
  }
  return { requests, claims };
}
