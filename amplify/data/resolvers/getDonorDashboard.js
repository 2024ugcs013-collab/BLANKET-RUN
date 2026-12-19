import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "Query",
    query: {
      expression: "PK = :pk",
      expressionValues: util.dynamodb.toMapValues({ ":pk": `DONOR#${ctx.identity.sub}` }),
    },
    scanIndexForward: false,
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  let donor = null;
  const pickups = [];
  for (const item of ctx.result.items || []) {
    const { otp, ...safe } = item;
    if (safe.SK === "METADATA" || safe.entityType === "Donor") {
      donor = safe;
    } else if (safe.entityType === "PickupRequest" || (safe.SK && safe.SK.startsWith("PICKUP#"))) {
      pickups.push(safe);
    }
  }
  return { donor, pickups };
}
