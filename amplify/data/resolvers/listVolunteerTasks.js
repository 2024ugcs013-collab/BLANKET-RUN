import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const prefix = ctx.args.prefix;
  if (typeof prefix === "string" && prefix.length > 0) {
    return {
      operation: "Query",
      index: "GSI1_Volunteer",
      query: {
        expression: "GSI1PK = :pk AND begins_with(GSI1SK, :sk)",
        expressionValues: util.dynamodb.toMapValues({
          ":pk": `VOL#${ctx.identity.sub}`,
          ":sk": prefix,
        }),
      },
      scanIndexForward: false,
    };
  }
  return {
    operation: "Query",
    index: "GSI1_Volunteer",
    query: {
      expression: "GSI1PK = :pk",
      expressionValues: util.dynamodb.toMapValues({
        ":pk": `VOL#${ctx.identity.sub}`,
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
    volunteer: ctx.stash.volunteer || null,
    pickups,
    claims,
  };
}
