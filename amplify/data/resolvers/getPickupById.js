import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "Query",
    index: "GSI3_Ref",
    query: {
      expression: "GSI3PK = :pk",
      expressionValues: util.dynamodb.toMapValues({ ":pk": `PICKUP#${ctx.args.pickupId}` }),
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const item = (ctx.result.items || [])[0];
  if (!item) return null;
  const { otp, ...safe } = item;
  return safe;
}
