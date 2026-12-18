import { defineFunction } from "@aws-amplify/backend";

export const createShelterRequest = defineFunction({
  name: "create-shelter-request",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
