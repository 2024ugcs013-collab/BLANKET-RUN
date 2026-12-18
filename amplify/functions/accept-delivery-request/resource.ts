import { defineFunction } from "@aws-amplify/backend";

export const acceptDeliveryRequest = defineFunction({
  name: "accept-delivery-request",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
