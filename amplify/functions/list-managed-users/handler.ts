import { BatchGetCommand } from "@aws-sdk/lib-dynamodb";
import {
  CognitoIdentityProviderClient,
  ListUsersInGroupCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { ddb, DomainError, TABLE } from "../../shared/lib";
import { AppSyncEvent } from "../../shared/types";

const cognito = new CognitoIdentityProviderClient({});
const MANAGED_GROUPS = ["Volunteer", "Shelter"] as const;

interface CognitoManagedUser {
  sub: string;
  email: string;
  role: "Volunteer" | "Shelter";
  userStatus: string;
  enabled: boolean;
  createdAt: string;
}

async function listGroupUsers(
  userPoolId: string,
  groupName: "Volunteer" | "Shelter"
): Promise<CognitoManagedUser[]> {
  const out: CognitoManagedUser[] = [];
  let nextToken: string | undefined;

  do {
    const resp = await cognito.send(
      new ListUsersInGroupCommand({
        UserPoolId: userPoolId,
        GroupName: groupName,
        Limit: 60,
        NextToken: nextToken,
      })
    );

    for (const user of resp.Users ?? []) {
      const attrs = user.Attributes ?? [];
      const sub =
        attrs.find((a) => a.Name === "sub")?.Value ?? user.Username ?? "";
      const email =
        attrs.find((a) => a.Name === "email")?.Value ?? user.Username ?? "";
      if (!sub) continue;

      out.push({
        sub,
        email,
        role: groupName,
        userStatus: user.UserStatus ?? "UNKNOWN",
        enabled: user.Enabled ?? true,
        createdAt: user.UserCreateDate
          ? user.UserCreateDate.toISOString()
          : new Date(0).toISOString(),
      });
    }

    nextToken = resp.NextToken;
  } while (nextToken);

  return out;
}

export const handler = async (ev: AppSyncEvent<any>) => {
  assertGroup(ev, ["Admin"]);

  const roleArg = ev.arguments?.role;
  if (
    roleArg != null &&
    roleArg !== "" &&
    roleArg !== "Volunteer" &&
    roleArg !== "Shelter"
  ) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }

  const userPoolId = process.env.USER_POOL_ID || process.env.AMPLIFY_AUTH_USERPOOL_ID;
  if (!userPoolId) {
    throw new Error("USER_POOL_ID environment variable is not configured");
  }

  const targetGroups: Array<"Volunteer" | "Shelter"> =
    roleArg === "Volunteer" || roleArg === "Shelter"
      ? [roleArg]
      : [...MANAGED_GROUPS];

  const groupResults = await Promise.all(
    targetGroups.map((g) => listGroupUsers(userPoolId, g))
  );
  const cognitoUsers = groupResults.flat();

  const profileMap = new Map<string, Record<string, any>>();
  for (let i = 0; i < cognitoUsers.length; i += 100) {
    const chunk = cognitoUsers.slice(i, i + 100);
    const reqKeys = chunk.map((u) =>
      u.role === "Volunteer" ? keys.volunteer(u.sub) : keys.shelter(u.sub)
    );
    const resp = await ddb.send(
      new BatchGetCommand({
        RequestItems: {
          [TABLE]: { Keys: reqKeys },
        },
      })
    );
    for (const item of resp.Responses?.[TABLE] ?? []) {
      profileMap.set(`${item.PK}#${item.SK}`, item);
    }
  }

  const users = cognitoUsers
    .map((u) => {
      const k = u.role === "Volunteer" ? keys.volunteer(u.sub) : keys.shelter(u.sub);
      const profile = profileMap.get(`${k.PK}#${k.SK}`);
      return {
        sub: u.sub,
        email: u.email,
        role: u.role,
        name: profile?.name ?? u.email,
        phone: profile?.phone ?? profile?.contactPhone,
        address: profile?.address,
        lat: profile?.lat,
        lng: profile?.lng,
        vehicleCapacityUnits: profile?.vehicleCapacityUnits,
        remainingCapacity: profile?.remainingCapacity,
        userStatus: u.userStatus,
        enabled: u.enabled,
        createdAt: profile?.createdAt ?? u.createdAt,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { users };
};
