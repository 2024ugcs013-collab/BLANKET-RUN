import { defineFunction } from "@aws-amplify/backend";

export const createPickupRequest = defineFunction({
  name: "create-pickup-request",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
