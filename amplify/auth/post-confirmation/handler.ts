import type { PostConfirmationTriggerHandler } from "aws-lambda";
import { CognitoIdentityProviderClient, AdminAddUserToGroupCommand } from "@aws-sdk/client-cognito-identity-provider";

const cognito = new CognitoIdentityProviderClient({});
const ALLOWED_GROUPS = new Set(["Donor", "Volunteer", "Shelter"]);

export const handler: PostConfirmationTriggerHandler = async (event) => {
  const requested = event.request.userAttributes["custom:role"] || "Donor";
  const groupName = ALLOWED_GROUPS.has(requested) ? requested : "Donor";

  await cognito.send(
    new AdminAddUserToGroupCommand({
      GroupName: groupName,
      Username: event.userName,
      UserPoolId: event.userPoolId,
    })
  );
  return event;
};