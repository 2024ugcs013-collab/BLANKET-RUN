import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import {
  AdminAddUserToGroupCommand,
  AdminListGroupsForUserCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";
import { ddb, DomainError, ensureCollectionPointStockItems, TABLE } from "../../shared/lib";
import { keys } from "../../shared/keys";
import {
  ALL_USER_ROLES,
  buildCollectionPointItem,
  buildDonorItem,
  buildShelterItem,
  buildVolunteerItem,
  normalizePhone10,
  parseLatLng,
  trimOptional,
  validateVehicleCapacity,
} from "../../shared/profiles";
import { AppSyncEvent } from "../../shared/types";

const cognito = new CognitoIdentityProviderClient({});

function resolveProfileKey(role: string, sub: string, collectionPointId: string) {
  if (role === "Volunteer") return keys.volunteer(sub);
  if (role === "Shelter") return keys.shelter(sub);
  if (role === "Admin") return keys.cp(collectionPointId);
  return keys.donor(sub);
}

async function listUserGroups(userPoolId: string, username: string): Promise<Set<string>> {
  const resp = await cognito.send(
    new AdminListGroupsForUserCommand({
      UserPoolId: userPoolId,
      Username: username,
    })
  );
  return new Set(
    (resp.Groups ?? [])
      .map((g) => g.GroupName)
      .filter((name): name is string => Boolean(name))
  );
}

export const handler = async (ev: AppSyncEvent<any>) => {
  const sub = ev.identity?.sub;
  if (!sub) {
    throw new DomainError("UNAUTHORIZED");
  }

  const username =
    ev.identity?.username ||
    (typeof ev.identity?.claims?.["cognito:username"] === "string"
      ? ev.identity.claims["cognito:username"]
      : sub);

  const {
    role,
    name,
    phone,
    email,
    address,
    lat,
    lng,
    vehicleCapacityUnits,
    collectionPointId,
  } = ev.arguments ?? {};

  const trimmedName = trimOptional(name);
  if (typeof role !== "string" || !ALL_USER_ROLES.has(role) || !trimmedName) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }

  const trimmedCpId = trimOptional(collectionPointId) ?? "";
  if (role === "Admin" && !trimmedCpId) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }

  const coords = parseLatLng(lat, lng);
  const parsedCap =
    role === "Volunteer" ? validateVehicleCapacity(vehicleCapacityUnits) : 40;

  const userPoolId = process.env.USER_POOL_ID || process.env.AMPLIFY_AUTH_USERPOOL_ID;
  if (!userPoolId) {
    throw new Error("USER_POOL_ID environment variable is not configured");
  }

  const currentGroups = await listUserGroups(userPoolId, username);
  const existingRoleGroups = [...currentGroups].filter((g) => ALL_USER_ROLES.has(g));

  // Security rule: only Donor accounts may self-register. Volunteer, Shelter, and Admin
  // accounts are sign-in only (provisioned externally/by Admin) and may only update their own role.
  if (role === "Donor") {
    if (existingRoleGroups.length > 0 && !currentGroups.has("Donor")) {
      throw new DomainError("FORBIDDEN");
    }
  } else if (!currentGroups.has(role)) {
    throw new DomainError("ADMIN_REGISTRATION_REQUIRED");
  }

  const key = resolveProfileKey(role, sub, trimmedCpId);
  const { Item: existing } = await ddb.send(new GetCommand({ TableName: TABLE, Key: key }));
  const now = new Date().toISOString();

  const trimmedPhone = normalizePhone10(phone);
  const trimmedEmail = trimOptional(email);
  const trimmedAddress = trimOptional(address);

  let item: Record<string, any>;
  if (role === "Volunteer") {
    item = buildVolunteerItem({
      sub,
      name: trimmedName,
      phone: trimmedPhone,
      email: trimmedEmail,
      vehicleCapacityUnits: parsedCap,
      now,
      existing,
    });
  } else if (role === "Shelter") {
    item = buildShelterItem({
      sub,
      name: trimmedName,
      phone: trimmedPhone,
      email: trimmedEmail,
      address: trimmedAddress,
      lat: coords.lat,
      lng: coords.lng,
      geohash5: coords.geohash5,
      now,
      existing,
    });
  } else if (role === "Admin") {
    item = buildCollectionPointItem({
      collectionPointId: trimmedCpId,
      adminSub: sub,
      name: trimmedName,
      address: trimmedAddress,
      lat: coords.lat,
      lng: coords.lng,
      geohash5: coords.geohash5,
      now,
      existing,
    });
  } else {
    item = buildDonorItem({
      sub,
      name: trimmedName,
      phone: trimmedPhone,
      email: trimmedEmail,
      address: trimmedAddress,
      lat: coords.lat,
      lng: coords.lng,
      geohash5: coords.geohash5,
      now,
      existing,
    });
  }

  await ddb.send(new PutCommand({ TableName: TABLE, Item: item }));

  if (role === "Admin") {
    await ensureCollectionPointStockItems(trimmedCpId, now);
  }

  if (role === "Donor" && !currentGroups.has("Donor")) {
    await cognito.send(
      new AdminAddUserToGroupCommand({
        UserPoolId: userPoolId,
        Username: username,
        GroupName: "Donor",
      })
    );
  }

  return item;
};
