import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "GetItem",
    key: util.dynamodb.toMapValues({
      PK: `NOTIF#${ctx.identity.sub}`,
      SK: `OTP#${ctx.args.refId}`,
    }),
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const item = ctx.result;
  if (!item) return null;
  if (ctx.args.purpose && item.purpose && item.purpose !== ctx.args.purpose) {
    return null;
  }
  if (item.expiresAt && item.expiresAt <= util.time.nowEpochMilliSeconds()) {
    return null;
  }
  return item;
}
