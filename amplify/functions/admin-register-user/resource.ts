import { defineFunction } from "@aws-amplify/backend";

export const adminRegisterUser = defineFunction({
  name: "admin-register-user",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
});
