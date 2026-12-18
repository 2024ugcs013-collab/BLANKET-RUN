import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "Query",
    index: "GSI2_Owner",
    query: {
      expression: "GSI2PK = :pk AND begins_with(GSI2SK, :sk)",
      expressionValues: util.dynamodb.toMapValues({
        ":pk": `SHELTER#${ctx.identity.sub}`,
        ":sk": ctx.args.prefix,
      }),
    },
    scanIndexForward: false,
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  return ctx.result.items;
}