import { defineFunction } from "@aws-amplify/backend";

export const markPickedUp = defineFunction({
  name: "mark-picked-up",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
