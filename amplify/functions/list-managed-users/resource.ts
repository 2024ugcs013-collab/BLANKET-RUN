import { defineFunction } from "@aws-amplify/backend";

export const listManagedUsers = defineFunction({
  name: "list-managed-users",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
