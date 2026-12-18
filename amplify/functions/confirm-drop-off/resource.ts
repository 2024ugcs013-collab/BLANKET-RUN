import { defineFunction } from "@aws-amplify/backend";

export const confirmDropOff = defineFunction({
  name: "confirm-drop-off",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
