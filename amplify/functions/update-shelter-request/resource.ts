import { defineFunction } from "@aws-amplify/backend";

export const updateShelterRequest = defineFunction({
  name: "update-shelter-request",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
