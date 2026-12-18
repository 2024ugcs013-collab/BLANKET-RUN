import { defineFunction } from "@aws-amplify/backend";

export const cancelClaim = defineFunction({
  name: "cancel-claim",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
