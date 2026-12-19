import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const hasPrefix = !!ctx.args.prefix;
  const values = { ":pk": `CPQ#${ctx.args.collectionPointId}` };
  let expression = "GSI4PK = :pk";
  if (hasPrefix) {
    expression = "GSI4PK = :pk AND begins_with(GSI4SK, :sk)";
    values[":sk"] = ctx.args.prefix;
  }
  return {
    operation: "Query",
    index: "GSI4_Geo",
    query: {
      expression,
      expressionValues: util.dynamodb.toMapValues(values),
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  return ctx.result.items;
}