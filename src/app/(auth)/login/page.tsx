"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  confirmSignIn,
  confirmSignUp,
  fetchAuthSession,
  resendSignUpCode,
  signIn,
  signOut,
} from "aws-amplify/auth";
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

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const justVerified = searchParams.get("verified") === "1";

  const { switchMockRole } = useAuthRole();
  const { hasConfig } = useAmplifyConfigStatus();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [needsNewPassword, setNeedsNewPassword] = useState(false);
  const [needsConfirmEmail, setNeedsConfirmEmail] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState<string | null>(
    justVerified ? "Email verified! Sign in below to continue." : null
  );
  const [error, setError] = useState<string | null>(null);

  const completeSignedInNavigation = async () => {
    const session = await fetchAuthSession({ forceRefresh: true });
    const groups = session.tokens?.idToken?.payload["cognito:groups"];
    const role = getPrimaryRole(groups);
    notifyAuthChanged();
    router.push(role ? getRoleHomeRoute(role) : "/onboarding");
  };

  const signInFresh = async (normalizedEmail: string, userPassword: string) => {
    try {
      return await signIn({
        username: normalizedEmail,
        password: userPassword,
      });
    } catch (err) {
      const isAlreadySignedIn =
        err instanceof Error &&
        (err.name === "UserAlreadyAuthenticatedException" ||
          err.message.toLowerCase().includes("already a signed in user"));
      if (!isAlreadySignedIn) {
        throw err;
      }
      await signOut();
      return await signIn({
        username: normalizedEmail,
        password: userPassword,
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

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
      const result = await signInFresh(normalizedEmail, password);

      if (!result.isSignedIn) {
        if (result.nextStep.signInStep === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") {
          setNeedsNewPassword(true);
          return;
        }
        if (result.nextStep.signInStep === "CONFIRM_SIGN_UP") {
          setEmail(normalizedEmail);
          setNeedsConfirmEmail(true);
          setNotice(
            `Please verify ${normalizedEmail} with the code from your email (check Spam/Junk or resend below).`
          );
          return;
        }
        setError(
          `Additional sign-in step required (${result.nextStep.signInStep}).`
        );
        return;
      }

      await completeSignedInNavigation();
    } catch (err) {
      const errName = err instanceof Error ? err.name : "";
      if (errName === "UserNotConfirmedException") {
        setEmail(normalizedEmail);
        setNeedsConfirmEmail(true);
        setNotice(
          `Your email ${normalizedEmail} is not verified yet. Enter your verification code or resend a new one.`
        );
      } else {
        setError(parseDomainError(err).message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!verificationCode.trim()) {
      setError("Enter the 6-digit verification code from your email.");
      return;
    }

    setLoading(true);
    try {
      configureAmplifyClient();
      await confirmSignUp({
        username: normalizedEmail,
        confirmationCode: verificationCode.trim(),
      });

      if (password) {
        const result = await signInFresh(normalizedEmail, password);
        if (result.isSignedIn) {
          await completeSignedInNavigation();
          return;
        }
      }

      setNeedsConfirmEmail(false);
      setVerificationCode("");
      setNotice("Email verified! Sign in below to continue.");
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setError(null);
    setNotice(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError("Enter your email address before requesting a new code.");
      return;
    }

    setResending(true);
    try {
      configureAmplifyClient();
      const res = await resendSignUpCode({ username: normalizedEmail });
      setNotice(
        `A new verification code was sent to ${res.destination || normalizedEmail}. Check your Inbox and Spam/Junk folder.`
      );
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setResending(false);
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
                : needsConfirmEmail
                  ? "Verify Your Email"
                  : `Sign in to ${APP_NAME}`}
            </CardTitle>
            <CardDescription>
              {needsNewPassword
                ? `Create a permanent password for ${email.trim().toLowerCase()} before continuing.`
                : needsConfirmEmail
                  ? `Enter the verification code sent to ${email.trim().toLowerCase()}.`
                  : "Sign in with your Donor, Volunteer, Night Shelter, or Hub Admin credentials."}
            </CardDescription>
          </div>
        </CardHeader>

        {needsConfirmEmail ? (
          <form onSubmit={handleConfirmEmail} className="space-y-4">
            {notice && <Alert tone="success">{notice}</Alert>}
            {error && <Alert tone="error">{error}</Alert>}

            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label="Verification Code"
              inputMode="numeric"
              placeholder="6-digit code"
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              required
            />

            <Button type="submit" fullWidth loading={loading} variant="primary">
              Verify Email & Sign In
            </Button>

            <Button
              type="button"
              fullWidth
              variant="outline"
              loading={resending}
              onClick={() => void handleResendCode()}
            >
              Resend Verification Code
            </Button>

            <button
              type="button"
              onClick={() => {
                setNeedsConfirmEmail(false);
                setError(null);
                setNotice(null);
              }}
              className="block w-full text-center text-xs font-medium text-[#52677C] hover:text-[#102D49] underline"
            >
              Back to sign in
            </button>
          </form>
        ) : needsNewPassword ? (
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
            {notice && <Alert tone="success">{notice}</Alert>}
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

        <p className="mt-4 text-center text-xs text-[#52677C]">
          Want to donate blankets?{" "}
          <Link href="/signup" className="font-semibold text-[#102D49] underline">
            Register as a Donor
          </Link>
          <span className="block mt-1">
            Volunteers, Night Shelters, and Admins use Admin-issued credentials only.
          </span>
        </p>
      </Card>

      {USE_MOCKS && (
        <Card className="border-[#C6DAEB] bg-[#EDF4FA]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#102D49]">
            Mock Mode Quick Sign-In
          </p>
          <p className="mt-1 text-xs text-[#52677C]">
            Select any Delhi NCR persona to test end-to-end flows locally:
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(["Donor", "Volunteer", "Shelter", "Admin"] as UserRole[]).map(
              (r) => (
                <Button
                  key={r}
                  type="button"
                  size="sm"
                  variant="outline"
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

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <Card elevated>
          <CardHeader>
            <div>
              <CardTitle>Sign in to {APP_NAME}</CardTitle>
              <CardDescription>Loading sign-in form...</CardDescription>
            </div>
          </CardHeader>
        </Card>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
