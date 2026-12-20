import { defineFunction } from "@aws-amplify/backend";

export const escalatePendingPickups = defineFunction({
  name: "escalate-pending-pickups",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 30,
  schedule: "every 30m",
});
