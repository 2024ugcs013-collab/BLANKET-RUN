import fs from "node:fs";
import path from "node:path";
import { createServerRunner } from "@aws-amplify/adapter-nextjs";
import { fetchAuthSession } from "aws-amplify/auth/server";
import type { ResourcesConfig } from "aws-amplify";
import { cookies } from "next/headers";
import { USE_MOCKS } from "@/lib/constants";
import { extractRolesFromGroups, getPrimaryRole } from "@/lib/auth-helpers";
import { getMockSessionUser } from "@/lib/mock-data";
import type { AuthSessionUser } from "@/types/api";

export function getAmplifyOutputsConfig(): ResourcesConfig | null {
  const raw = process.env.NEXT_PUBLIC_AMPLIFY_OUTPUTS;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as ResourcesConfig;
      if (parsed && Object.keys(parsed).length > 0) return parsed;
    } catch {
      // fall through
    }
  }

  try {
    const outputsPath = path.join(process.cwd(), "amplify_outputs.json");
    if (fs.existsSync(outputsPath)) {
      const content = fs.readFileSync(outputsPath, "utf8").trim();
      if (content.length > 2) {
        const parsed = JSON.parse(content) as ResourcesConfig;
        if (parsed && Object.keys(parsed).length > 0) return parsed;
      }
    }
  } catch {
    // ignore file read errors when amplify_outputs.json is empty or absent
  }

  return null;
}

export const { runWithAmplifyServerContext } = createServerRunner({
  config: getAmplifyOutputsConfig() ?? {},
});

export async function getServerSessionUser(): Promise<AuthSessionUser | null> {
  if (USE_MOCKS) {
    return getMockSessionUser();
  }

  try {
    return await runWithAmplifyServerContext({
      nextServerContext: { cookies },
      operation: async (contextSpec) => {
        const session = await fetchAuthSession(contextSpec);
        const idToken = session.tokens?.idToken;
        if (!idToken) return null;

        const payload = idToken.payload;
        const sub = typeof payload.sub === "string" ? payload.sub : "";
        if (!sub) return null;

        const email =
          typeof payload.email === "string" ? payload.email : undefined;
        const groups = extractRolesFromGroups(payload["cognito:groups"]);
        const role = getPrimaryRole(groups);

        return {
          sub,
          email,
          role,
          groups,
          hasProfile: Boolean(role),
        };
      },
    });
  } catch {
    return null;
  }
}
