import { PutCommand } from "@aws-sdk/lib-dynamodb";
import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";
import { assertGroup } from "../../shared/auth";
import { ddb, DomainError, TABLE } from "../../shared/lib";
import {
  buildShelterItem,
  buildVolunteerItem,
  normalizePhone10,
  parseLatLng,
  trimOptional,
  validateVehicleCapacity,
} from "../../shared/profiles";
import { AppSyncEvent } from "../../shared/types";

const cognito = new CognitoIdentityProviderClient({});
const ALLOWED_MANAGED_ROLES = new Set(["Volunteer", "Shelter"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapCognitoError(err: any): never {
  if (err?.name === "UsernameExistsException") {
    throw new DomainError("USER_ALREADY_EXISTS");
  }
  if (err?.name === "InvalidPasswordException") {
    throw new DomainError("INVALID_PASSWORD");
  }
  if (err?.name === "InvalidParameterException") {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }
  throw err;
}

export const handler = async (ev: AppSyncEvent<any>) => {
  assertGroup(ev, ["Admin"]);

  const {
    role,
    email,
    password,
    name,
    phone,
    address,
    lat,
    lng,
    vehicleCapacityUnits,
    requirePasswordChange,
    sendInviteEmail,
  } = ev.arguments ?? {};

  const trimmedEmail = trimOptional(email)?.toLowerCase();
  const trimmedName = trimOptional(name);
  const trimmedPhone = normalizePhone10(phone);
  const trimmedAddress = trimOptional(address);
  const rawPassword = typeof password === "string" ? password : "";

  if (
    typeof role !== "string" ||
    !ALLOWED_MANAGED_ROLES.has(role) ||
    !trimmedEmail ||
    !EMAIL_RE.test(trimmedEmail) ||
    rawPassword.length < 8 ||
    !trimmedName
  ) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }

  const coords = parseLatLng(lat, lng);
  if (role === "Shelter" && (!trimmedAddress || !coords.hasLatLng)) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }

  const cap =
    role === "Volunteer" ? validateVehicleCapacity(vehicleCapacityUnits) : 40;

  const userPoolId = process.env.USER_POOL_ID || process.env.AMPLIFY_AUTH_USERPOOL_ID;
  if (!userPoolId) {
    throw new Error("USER_POOL_ID environment variable is not configured");
  }

  let createdUsername: string;
  let createdSub: string;
  try {
    const createResp = await cognito.send(
      new AdminCreateUserCommand({
        UserPoolId: userPoolId,
        Username: trimmedEmail,
        TemporaryPassword: rawPassword,
        ...(sendInviteEmail ? {} : { MessageAction: "SUPPRESS" }),
        UserAttributes: [
          { Name: "email", Value: trimmedEmail },
          { Name: "email_verified", Value: "true" },
        ],
      })
    );
    createdUsername = createResp.User?.Username ?? trimmedEmail;
    createdSub =
      createResp.User?.Attributes?.find((a) => a.Name === "sub")?.Value ??
      createdUsername;
  } catch (err) {
    mapCognitoError(err);
  }

  const now = new Date().toISOString();
  const forceChange = requirePasswordChange === true;

  try {
    if (!forceChange) {
      await cognito.send(
        new AdminSetUserPasswordCommand({
          UserPoolId: userPoolId,
          Username: createdUsername,
          Password: rawPassword,
          Permanent: true,
        })
      );
    }

    await cognito.send(
      new AdminAddUserToGroupCommand({
        UserPoolId: userPoolId,
        Username: createdUsername,
        GroupName: role,
      })
    );

    const item =
      role === "Volunteer"
        ? buildVolunteerItem({
            sub: createdSub,
            name: trimmedName,
            phone: trimmedPhone,
            email: trimmedEmail,
            vehicleCapacityUnits: cap,
            now,
          })
        : buildShelterItem({
            sub: createdSub,
            name: trimmedName,
            phone: trimmedPhone,
            email: trimmedEmail,
            address: trimmedAddress,
            lat: coords.lat,
            lng: coords.lng,
            geohash5: coords.geohash5,
            now,
          });

    await ddb.send(new PutCommand({ TableName: TABLE, Item: item }));

    return {
      user: {
        sub: createdSub,
        email: trimmedEmail,
        role,
        name: trimmedName,
        phone: trimmedPhone,
        address: trimmedAddress,
        vehicleCapacityUnits: role === "Volunteer" ? cap : undefined,
        remainingCapacity: role === "Volunteer" ? cap : undefined,
        userStatus: forceChange ? "FORCE_CHANGE_PASSWORD" : "CONFIRMED",
        enabled: true,
        createdAt: now,
      },
      profile: item,
    };
  } catch (err) {
    await cognito
      .send(
        new AdminDeleteUserCommand({
          UserPoolId: userPoolId,
          Username: createdUsername,
        })
      )
      .catch(() => {});
    mapCognitoError(err);
  }
};
