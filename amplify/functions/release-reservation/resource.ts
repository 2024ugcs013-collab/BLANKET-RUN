import { defineFunction } from "@aws-amplify/backend";

export const releaseReservation = defineFunction({
  name: "release-reservation",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
