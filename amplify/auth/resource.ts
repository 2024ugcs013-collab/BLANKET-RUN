import { defineAuth } from "@aws-amplify/backend";
import { postConfirmation } from "./post-confirmation/resource";

const sesFromEmail = process.env.SES_FROM_EMAIL?.trim();
const sesFromName = process.env.SES_FROM_NAME?.trim() || "ShelterSync";
const sesReplyTo = process.env.SES_REPLY_TO?.trim();

export const auth = defineAuth({
  loginWith: {
    email: {
      verificationEmailStyle: "CODE",
      verificationEmailSubject: "ShelterSync — Verify your email",
      verificationEmailBody: (createCode) =>
        `Welcome to ShelterSync! Your verification code is ${createCode()}.`,
    },
  },
  ...(sesFromEmail
    ? {
        senders: {
          email: {
            fromEmail: sesFromEmail,
            fromName: sesFromName,
            ...(sesReplyTo ? { replyTo: sesReplyTo } : {}),
          },
        },
      }
    : {}),
  groups: ["Donor", "Volunteer", "Admin", "Shelter"],
  triggers: {
    postConfirmation,
  },
  access: (allow) => [
    allow.resource(postConfirmation).to(["addUserToGroup", "listGroupsForUser"]),
  ],
});