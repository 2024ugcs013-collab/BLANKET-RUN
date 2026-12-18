import { defineFunction } from "@aws-amplify/backend";

export const cancelPickupRequest = defineFunction({
  name: "cancel-pickup-request",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
