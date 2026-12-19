import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const prefix = ctx.args.prefix;
  if (typeof prefix === "string" && prefix.length > 0) {
    return {
      operation: "Query",
      index: "GSI2_Owner",
      query: {
        expression: "GSI2PK = :pk AND begins_with(GSI2SK, :sk)",
        expressionValues: util.dynamodb.toMapValues({
          ":pk": `SHELTER#${ctx.identity.sub}`,
          ":sk": prefix,
        }),
      },
      scanIndexForward: false,
    };
  }
  return {
    operation: "Query",
    index: "GSI2_Owner",
    query: {
      expression: "GSI2PK = :pk",
      expressionValues: util.dynamodb.toMapValues({
        ":pk": `SHELTER#${ctx.identity.sub}`,
      }),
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
