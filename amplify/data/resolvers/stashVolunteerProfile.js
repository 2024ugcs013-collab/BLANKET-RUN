import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "GetItem",
    key: util.dynamodb.toMapValues({ PK: `VOL#${ctx.identity.sub}`, SK: "METADATA" }),
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  ctx.stash.volunteer = ctx.result || null;
  return ctx.stash.volunteer;
}
