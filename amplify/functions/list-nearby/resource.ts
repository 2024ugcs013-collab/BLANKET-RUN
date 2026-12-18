import { defineFunction } from "@aws-amplify/backend";

export const listNearby = defineFunction({
  name: "list-nearby",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
