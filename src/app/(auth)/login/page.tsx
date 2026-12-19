"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { confirmSignIn, fetchAuthSession, signIn } from "aws-amplify/auth";
import { APP_NAME, ROLE_LABELS, USE_MOCKS } from "@/lib/constants";
import {
  getPrimaryRole,
  getRoleHomeRoute,
  parseDomainError,
} from "@/lib/auth-helpers";
import { configureAmplifyClient } from "@/lib/amplify-client";
import { notifyAuthChanged, useAuthRole } from "@/hooks/useAuthRole";
import { useAmplifyConfigStatus } from "@/components/auth/AmplifyProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import type { UserRole } from "@/types/api";

export default function LoginPage() {
  const router = useRouter();
  const { switchMockRole } = useAuthRole();
  const { hasConfig } = useAmplifyConfigStatus();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [needsNewPassword, setNeedsNewPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const completeSignedInNavigation = async () => {
    const session = await fetchAuthSession();
    const groups = session.tokens?.idToken?.payload["cognito:groups"];
    const role = getPrimaryRole(groups);
    notifyAuthChanged();
    router.push(role ? getRoleHomeRoute(role) : "/onboarding");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (USE_MOCKS) {
      setError("In mock mode, pick one of the Delhi demo roles below.");
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setError("Enter both your email and password.");
      return;
    }

    setLoading(true);
    try {
      configureAmplifyClient();
      const result = await signIn({
        username: normalizedEmail,
        password,
      });

      if (!result.isSignedIn) {
        if (result.nextStep.signInStep === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") {
          setNeedsNewPassword(true);
          return;
        }
        setError(
          `Additional sign-in step required (${result.nextStep.signInStep}).`
        );
        return;
      }

      await completeSignedInNavigation();
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const result = await confirmSignIn({
        challengeResponse: newPassword,
      });
      if (!result.isSignedIn) {
        setError(
          `Additional sign-in step required (${result.nextStep.signInStep}).`
        );
        return;
      }
      await completeSignedInNavigation();
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const handleMockLogin = (role: UserRole) => {
    switchMockRole(role);
    router.push(getRoleHomeRoute(role));
  };

  return (
    <div className="space-y-4">
      <Card elevated>
        <CardHeader>
          <div>
            <CardTitle>
              {needsNewPassword
                ? "Set Your New Password"
                : `Sign in to ${APP_NAME}`}
            </CardTitle>
            <CardDescription>
              {needsNewPassword
                ? `Create a permanent password for ${email.trim().toLowerCase()} before continuing.`
                : "Sign in with your Donor, Volunteer, Night Shelter, or Hub Admin credentials."}
            </CardDescription>
          </div>
        </CardHeader>

        {needsNewPassword ? (
          <form onSubmit={handleCompleteNewPassword} className="space-y-4">
            {error && <Alert tone="error">{error}</Alert>}

            <Input
              label="New Password"
              type="password"
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />

            <Input
              label="Confirm New Password"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              required
            />

            <Button type="submit" fullWidth loading={loading} variant="primary">
              Update Password & Sign In
            </Button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {!USE_MOCKS && !hasConfig && (
              <Alert tone="warning" title="Backend Not Configured Yet">
                Set <code>NEXT_PUBLIC_USE_MOCKS=true</code> in{" "}
                <code>.env.local</code> to preview all roles with seeded Delhi
                mock data, or deploy your Amplify sandbox to populate{" "}
                <code>amplify_outputs.json</code>.
              </Alert>
            )}
            {error && <Alert tone="error">{error}</Alert>}

            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              placeholder="you@example.org"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required={!USE_MOCKS}
            />

            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required={!USE_MOCKS}
            />

            <Button type="submit" fullWidth loading={loading} variant="primary">
              Sign In
            </Button>
          </form>
        )}

        <p className="mt-4 text-center text-xs text-[#64748B]">
          Want to donate blankets?{" "}
          <Link href="/signup" className="font-bold text-[#0F3D3E] underline">
            Register as a Donor
          </Link>
          <span className="block mt-1">
            Volunteers, Night Shelters, and Admins use Admin-issued credentials only.
          </span>
        </p>
      </Card>

      {USE_MOCKS && (
        <Card className="border-[#FED7AA] bg-[#FFF7ED]">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#C2410C]">
            Mock Mode Quick Sign-In
          </p>
          <p className="mt-1 text-xs text-[#7C2D12]">
            Select any Delhi NCR persona to test end-to-end flows locally:
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(["Donor", "Volunteer", "Shelter", "Admin"] as UserRole[]).map(
              (r) => (
                <Button
                  key={r}
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => handleMockLogin(r)}
                >
                  {ROLE_LABELS[r].shortLabel}
                </Button>
              )
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
