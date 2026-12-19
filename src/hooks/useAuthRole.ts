"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchAuthSession, signOut } from "aws-amplify/auth";
import { USE_MOCKS } from "@/lib/constants";
import { extractRolesFromGroups, getPrimaryRole } from "@/lib/auth-helpers";
import { configureAmplifyClient } from "@/lib/amplify-client";
import { getMockSessionUser, setMockRole } from "@/lib/mock-data";
import type { AuthSessionUser, UserRole } from "@/types/api";

export const AUTH_CHANGED_EVENT = "sheltersync:auth-changed";

export function notifyAuthChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
  }
}

export function useAuthRole() {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (options?: { forceRefresh?: boolean }) => {
    setLoading(true);
    try {
      if (USE_MOCKS) {
        setUser(getMockSessionUser());
        return;
      }

      configureAmplifyClient();
      const session = await fetchAuthSession(
        options?.forceRefresh ? { forceRefresh: true } : undefined
      );
      const idToken = session.tokens?.idToken;
      if (!idToken) {
        setUser(null);
        return;
      }
      const payload = idToken.payload;
      const sub = typeof payload.sub === "string" ? payload.sub : "";
      if (!sub) {
        setUser(null);
        return;
      }
      const email =
        typeof payload.email === "string" ? payload.email : undefined;
      const groups = extractRolesFromGroups(payload["cognito:groups"]);
      const role = getPrimaryRole(groups);

      setUser({
        sub,
        email,
        role,
        groups,
        hasProfile: Boolean(role),
      });
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const handler = () => {
      void refresh();
    };
    window.addEventListener(AUTH_CHANGED_EVENT, handler);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, handler);
  }, [refresh]);

  const switchMockRole = useCallback((role: UserRole | null) => {
    const updated = setMockRole(role);
    setUser(updated);
    notifyAuthChanged();
  }, []);

  const signOutUser = useCallback(async () => {
    if (USE_MOCKS) {
      setMockRole(null);
      setUser(null);
      notifyAuthChanged();
      return;
    }
    try {
      await signOut();
    } finally {
      setUser(null);
      notifyAuthChanged();
    }
  }, []);

  return {
    user,
    role: user?.role ?? null,
    groups: user?.groups ?? [],
    isAuthenticated: Boolean(user),
    loading,
    refresh,
    switchMockRole,
    signOutUser,
  };
}
