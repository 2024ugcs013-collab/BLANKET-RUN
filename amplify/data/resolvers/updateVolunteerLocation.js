import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const lat = ctx.args.live_lat;
  const lng = ctx.args.live_long;

  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    util.error("Invalid live_lat or live_long coordinates.", "INVALID_PROFILE_INPUT");
  }

  const now = util.time.nowISO8601();

  return {
    operation: "UpdateItem",
    key: util.dynamodb.toMapValues({
      PK: `VOL#${ctx.identity.sub}`,
      SK: "METADATA",
    }),
    update: {
      expression:
        "SET live_lat = :lat, live_long = :lng, locationUpdatedAt = :now, updatedAt = :now",
      expressionValues: util.dynamodb.toMapValues({
        ":lat": lat,
        ":lng": lng,
        ":now": now,
      }),
    },
    condition: {
      expression: "attribute_exists(PK)",
    },
  };
}

export function response(ctx) {
  if (ctx.error) {
    if (ctx.error.type === "DynamoDB:ConditionalCheckFailedException") {
      util.error("Volunteer profile not found.", "VOLUNTEER_NOT_FOUND");
    }
    util.error(ctx.error.message, ctx.error.type);
  }
  return ctx.result;
}
