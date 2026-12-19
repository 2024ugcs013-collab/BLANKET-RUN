import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "GetItem",
    key: util.dynamodb.toMapValues({ PK: `CLAIM#${ctx.args.claimId}`, SK: "METADATA" }),
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const item = ctx.result;
  if (!item) return null;
  const groups = ctx.identity.groups || [];
  const sub = ctx.identity.sub;
  if (!groups.includes("Admin") && item.volunteerId !== sub && item.shelterId !== sub) {
    util.unauthorized();
  }
  const safe = Object.assign({}, item);
  delete safe.otp;
  return safe;
}