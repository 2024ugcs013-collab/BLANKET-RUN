import { defineFunction } from "@aws-amplify/backend";

export const publishEvent = defineFunction({
  name: "publish-event",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
