import { AppSyncEvent, Group } from "./types";
import { DomainError } from "./lib";

export function assertGroup(ev: AppSyncEvent<any>, allowed: Group | Group[]): string {
  const groups = ev.identity?.groups || ev.identity?.claims?.["cognito:groups"] || [];
  const list = Array.isArray(allowed) ? allowed : [allowed];
  if (!list.some((g) => groups.includes(g))) throw new DomainError("FORBIDDEN");
  if (!ev.identity?.sub) throw new DomainError("UNAUTHORIZED");
  return ev.identity.sub;
}

export function assertOwner(sub: string, ownerId: string) {
  if (sub !== ownerId) throw new DomainError("FORBIDDEN_OWNER");
}