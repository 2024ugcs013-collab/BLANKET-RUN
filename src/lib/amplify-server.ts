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

function parseOutputsConfig(raw: string): ResourcesConfig | null {
  const trimmed = raw.trim();
  if (trimmed.length <= 2) return null;
  try {
    const parsed = JSON.parse(trimmed) as ResourcesConfig;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && Object.keys(parsed).length > 0) {
      return parsed;
    }
  } catch {
    // ignore invalid JSON
  }
  return null;
}

export function getAmplifyOutputsConfig(): ResourcesConfig | null {
  const candidatePaths = [
    path.join(process.cwd(), "amplify_outputs.json"),
    path.join(process.cwd(), "..", "amplify_outputs.json"),
    ...(process.platform === "win32" ? [] : ["/var/task/amplify_outputs.json"]),
  ];

  for (const outputsPath of candidatePaths) {
    try {
      if (fs.existsSync(outputsPath)) {
        const parsed = parseOutputsConfig(fs.readFileSync(outputsPath, "utf8"));
        if (parsed) return parsed;
      }
    } catch {
      // ignore file read errors when amplify_outputs.json is empty or absent
    }
  }

  const envOutputs = process.env.AMPLIFY_OUTPUTS || process.env.NEXT_PUBLIC_AMPLIFY_OUTPUTS;
  if (envOutputs) {
    const parsed = parseOutputsConfig(envOutputs);
    if (parsed) return parsed;
  }

  return null;
}

type ServerRunner = ReturnType<typeof createServerRunner>;

let cachedRunnerState: { key: string; runner: ServerRunner } | null = null;

function getServerRunner(): ServerRunner {
  const config = getAmplifyOutputsConfig();
  const key = config ? JSON.stringify(config) : "";
  if (!cachedRunnerState || cachedRunnerState.key !== key) {
    cachedRunnerState = {
      key,
      runner: createServerRunner({ config: config ?? {} }),
    };
  }
  return cachedRunnerState.runner;
}

export const runWithAmplifyServerContext: ServerRunner["runWithAmplifyServerContext"] = (
  input
) => getServerRunner().runWithAmplifyServerContext(input);

export async function getServerSessionUser(): Promise<AuthSessionUser | null> {
  if (USE_MOCKS) {
    return getMockSessionUser();
  }

  if (!getAmplifyOutputsConfig()) {
    return null;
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
