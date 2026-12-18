import {
  DOMAIN_ERROR_MESSAGES,
  ROLE_HOME_ROUTE,
} from "@/lib/constants";
import type {
  AppDomainError,
  DomainErrorCode,
  UserRole,
} from "@/types/api";

const VALID_ROLES: readonly UserRole[] = [
  "Admin",
  "Volunteer",
  "Shelter",
  "Donor",
];

export function extractRolesFromGroups(groups: unknown): UserRole[] {
  if (!Array.isArray(groups)) return [];
  return groups.filter((g): g is UserRole =>
    typeof g === "string" && VALID_ROLES.includes(g as UserRole)
  );
}

export function getPrimaryRole(groups?: unknown): UserRole | null {
  const valid = extractRolesFromGroups(groups);
  for (const priorityRole of VALID_ROLES) {
    if (valid.includes(priorityRole)) return priorityRole;
  }
  return null;
}

export function getRoleHomeRoute(role: UserRole | null): string {
  if (!role) return "/onboarding";
  return ROLE_HOME_ROUTE[role] ?? "/onboarding";
}

export function isRoleAllowed(
  role: UserRole | null,
  allowedRoles: UserRole[]
): boolean {
  if (!role) return false;
  return allowedRoles.includes(role);
}

export class DomainClientError extends Error implements AppDomainError {
  code: DomainErrorCode;

  constructor(code: DomainErrorCode, message?: string) {
    super(
      message ||
        DOMAIN_ERROR_MESSAGES[code] ||
        "An unexpected error occurred while processing your request."
    );
    this.name = "DomainClientError";
    this.code = code;
  }
}

export function parseDomainError(err: unknown): AppDomainError {
  if (err instanceof DomainClientError) {
    return { code: err.code, message: err.message };
  }

  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    typeof (err as { code?: unknown }).code === "string"
  ) {
    const code = (err as { code: DomainErrorCode }).code;
    const rawMsg =
      "message" in err && typeof (err as { message?: unknown }).message === "string"
        ? (err as { message: string }).message
        : undefined;
    return {
      code,
      message: DOMAIN_ERROR_MESSAGES[code] ?? rawMsg ?? code,
    };
  }

  const candidates: string[] = [];
  if (err instanceof Error) {
    candidates.push(err.message);
  } else if (typeof err === "string") {
    candidates.push(err);
  } else if (typeof err === "object" && err !== null) {
    const anyErr = err as {
      message?: string;
      errors?: Array<{ message?: string; errorType?: string }>;
    };
    if (anyErr.message) candidates.push(anyErr.message);
    if (Array.isArray(anyErr.errors)) {
      for (const item of anyErr.errors) {
        if (item?.message) candidates.push(item.message);
        if (item?.errorType) candidates.push(item.errorType);
      }
    }
  }

  const combined = candidates.join(" | ");
  for (const knownCode of Object.keys(DOMAIN_ERROR_MESSAGES)) {
    if (combined.includes(knownCode)) {
      return {
        code: knownCode,
        message: DOMAIN_ERROR_MESSAGES[knownCode],
      };
    }
  }

  return {
    code: "CONFLICT",
    message:
      candidates[0] ||
      "Something went wrong while contacting ShelterSync. Please try again.",
  };
}

export function getErrorMessage(err: unknown): string {
  return parseDomainError(err).message;
}
