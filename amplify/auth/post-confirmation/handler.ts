import type { PostConfirmationTriggerHandler } from "aws-lambda";
import { CognitoIdentityProviderClient, AdminAddUserToGroupCommand } from "@aws-sdk/client-cognito-identity-provider";

const cognito = new CognitoIdentityProviderClient({});
// Only Donor self-registration is permitted; Volunteer, Shelter, and Admin must be provisioned by an Admin.
const ALLOWED_SELF_REGISTER_GROUPS = new Set(["Donor"]);

export const handler: PostConfirmationTriggerHandler = async (event) => {
  const requested = event.request.userAttributes["custom:role"];
  if (requested && ALLOWED_SELF_REGISTER_GROUPS.has(requested)) {
    await cognito.send(
      new AdminAddUserToGroupCommand({
        GroupName: requested,
        Username: event.userName,
        UserPoolId: event.userPoolId,
      })
    );
  }
  return event;
};