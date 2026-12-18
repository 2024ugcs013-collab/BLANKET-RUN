import { defineFunction } from "@aws-amplify/backend";

export const upsertProfile = defineFunction({
  name: "upsert-profile",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
