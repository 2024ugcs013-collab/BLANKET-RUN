import type { PostConfirmationTriggerHandler } from "aws-lambda";
import {
  AdminAddUserToGroupCommand,
  AdminListGroupsForUserCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";

const cognito = new CognitoIdentityProviderClient({});
const ALL_ROLE_GROUPS = new Set(["Donor", "Volunteer", "Shelter", "Admin"]);
// Only Donor self-registration is permitted; Volunteer, Shelter, and Admin must be provisioned by an Admin.
const ALLOWED_SELF_REGISTER_GROUPS = new Set(["Donor"]);

export const handler: PostConfirmationTriggerHandler = async (event) => {
  if (event.triggerSource !== "PostConfirmation_ConfirmSignUp") {
    return event;
  }

  const existing = await cognito.send(
    new AdminListGroupsForUserCommand({
      Username: event.userName,
      UserPoolId: event.userPoolId,
    })
  );
  const hasRoleGroup = (existing.Groups ?? []).some(
    (g) => g.GroupName && ALL_ROLE_GROUPS.has(g.GroupName)
  );
  if (hasRoleGroup) {
    return event;
  }

  const requested = event.request.userAttributes["custom:role"];
  const targetGroup =
    requested && ALLOWED_SELF_REGISTER_GROUPS.has(requested)
      ? requested
      : !requested
        ? "Donor"
        : null;

  if (targetGroup) {
    await cognito.send(
      new AdminAddUserToGroupCommand({
        GroupName: targetGroup,
        Username: event.userName,
        UserPoolId: event.userPoolId,
      })
    );
  }

  return event;
};