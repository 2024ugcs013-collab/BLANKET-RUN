import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "Query",
    index: "GSI3_Ref",
    query: {
      expression: "GSI3PK = :pk",
      expressionValues: util.dynamodb.toMapValues({ ":pk": `REQ#${ctx.args.requestId}` }),
    },
    scanIndexForward: false,
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  let req = null;
  const rawClaims = [];
  for (const item of ctx.result.items || []) {
    const { otp, ...safe } = item;
    if (safe.entityType === "ShelterRequest" || safe.GSI3SK === "METADATA") {
      req = safe;
    } else if (safe.entityType === "Claim") {
      rawClaims.push(safe);
    }
  }
  if (!req) return null;

  const groups = ctx.identity.groups || [];
  const sub = ctx.identity.sub;
  const isAdminOrShelter = groups.includes("Admin") || req.shelterId === sub;
  const claims = [];
  for (const c of rawClaims) {
    if (isAdminOrShelter || c.volunteerId === sub) {
      claims.push(c);
    }
  }
  return { request: req, claims };
}
