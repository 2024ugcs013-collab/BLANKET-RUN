import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "Query",
    index: "GSI1_Volunteer",
    query: {
      expression: "GSI1PK = :pk AND begins_with(GSI1SK, :sk)",
      expressionValues: util.dynamodb.toMapValues({
        ":pk": `VOL#${ctx.identity.sub}`,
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