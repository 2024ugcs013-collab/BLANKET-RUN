import { defineFunction } from "@aws-amplify/backend";

export const adjustStock = defineFunction({
  name: "adjust-stock",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
