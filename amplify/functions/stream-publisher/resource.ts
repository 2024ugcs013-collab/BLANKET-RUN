import { defineFunction } from "@aws-amplify/backend";

export const streamPublisher = defineFunction({
  name: "stream-publisher",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 30,
  resourceGroupName: "stream",
});
