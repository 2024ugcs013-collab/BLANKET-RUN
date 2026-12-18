import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "Query",
    index: "GSI3_Ref",
    query: {
      expression: "GSI3PK = :pk",
      expressionValues: util.dynamodb.toMapValues({ ":pk": `REQ#${ctx.args.requestId}` }),
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  return ctx.result.items;
}