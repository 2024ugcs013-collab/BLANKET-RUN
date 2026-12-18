import { defineFunction } from "@aws-amplify/backend";

export const acceptPickupRequest = defineFunction({
  name: "accept-pickup-request",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
