import { defineFunction } from "@aws-amplify/backend";

export const reschedulePickupRequest = defineFunction({
  name: "reschedule-pickup-request",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
