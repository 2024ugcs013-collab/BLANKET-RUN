import { defineFunction } from "@aws-amplify/backend";

export const releasePickup = defineFunction({
  name: "release-pickup",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
