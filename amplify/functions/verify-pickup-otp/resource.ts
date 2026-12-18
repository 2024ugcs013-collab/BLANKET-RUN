import { defineFunction, secret } from "@aws-amplify/backend";

export const verifyPickupOtp = defineFunction({
  name: "verify-pickup-otp",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
  // environment: {
  //   OTP_HMAC_KEY: secret("OTP_HMAC_KEY"),
  // },
});
