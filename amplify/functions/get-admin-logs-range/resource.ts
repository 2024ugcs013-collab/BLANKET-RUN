import { defineFunction } from "@aws-amplify/backend";

export const getAdminLogsRange = defineFunction({
  name: "get-admin-logs-range",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
