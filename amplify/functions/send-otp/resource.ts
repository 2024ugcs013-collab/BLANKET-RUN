import { defineFunction, secret } from "@aws-amplify/backend";

export const sendOtp = defineFunction({
  name: "send-otp",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 15,
  // environment: {
  //   OTP_HMAC_KEY: secret("OTP_HMAC_KEY"),
  // },
});
