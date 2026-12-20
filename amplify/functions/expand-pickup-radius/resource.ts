import { defineFunction } from "@aws-amplify/backend";

export const expandPickupRadius = defineFunction({
  name: "expand-pickup-radius",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
