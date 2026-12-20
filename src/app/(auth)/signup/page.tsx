"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { confirmSignUp, resendSignUpCode, signUp } from "aws-amplify/auth";
import { APP_NAME, USE_MOCKS } from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import { configureAmplifyClient } from "@/lib/amplify-client";
import { useAuthRole } from "@/hooks/useAuthRole";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";

export default function SignupPage() {
  const router = useRouter();
  const { switchMockRole } = useAuthRole();
  const [step, setStep] = useState<"register" | "confirm">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [deliveryHint, setDeliveryHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (USE_MOCKS) {
      switchMockRole("Donor");
      router.push("/onboarding");
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      configureAmplifyClient();
      const res = await signUp({
        username: normalizedEmail,
        password,
        options: { userAttributes: { email: normalizedEmail } },
      });
      setEmail(normalizedEmail);

      if (res.isSignUpComplete) {
        router.push("/login?verified=1");
      } else {
        const dest =
          res.nextStep.signUpStep === "CONFIRM_SIGN_UP"
            ? res.nextStep.codeDeliveryDetails?.destination
            : undefined;
        setDeliveryHint(dest || normalizedEmail);
        setNotice(
          `Verification code sent to ${dest || normalizedEmail}. Please check your Inbox and Spam/Junk folder.`
        );
        setStep("confirm");
      }
    } catch (err) {
      const errName = err instanceof Error ? err.name : "";
      if (errName === "UsernameExistsException") {
        setError(
          "An account with this email already exists. Sign in at /login or enter your verification code below if it is not yet verified."
        );
      } else {
        setError(parseDomainError(err).message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError("Enter the email address you registered with.");
      return;
    }
    if (!code.trim()) {
      setError("Enter the 6-digit verification code from your email.");
      return;
    }

    setLoading(true);
    try {
      configureAmplifyClient();
      await confirmSignUp({
        username: normalizedEmail,
        confirmationCode: code.trim(),
      });
      router.push("/login?verified=1");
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
      const dest = res.destination || normalizedEmail;
      setDeliveryHint(dest);
      setNotice(
        `A new verification code was sent to ${dest}. Check your Inbox and Spam/Junk folder.`
      );
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setResending(false);
    }
  };

  return (
    <Card elevated>
      <CardHeader>
        <div>
          <CardTitle>
            {step === "register"
              ? `Donor Registration · ${APP_NAME}`
              : "Verify Your Donor Email"}
          </CardTitle>
          <CardDescription>
            {step === "register"
              ? "Create a Donor account to donate blankets and winter essentials from your doorstep."
              : `Enter the verification code sent to ${deliveryHint || email || "your email"}.`}
          </CardDescription>
        </div>
      </CardHeader>

      <Alert tone="info" className="mb-4">
        <span className="font-bold">Donor self-registration only.</span> Admin,
        Volunteer, and Night Shelter Home accounts are issued by a Hub Admin—
        <Link href="/login" className="ml-1 font-bold underline">
          sign in here
        </Link>{" "}
        using your existing credentials.
      </Alert>

      {notice && (
        <Alert tone="success" className="mb-4">
          {notice}
        </Alert>
      )}

      {error && (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      )}

      {step === "register" ? (
        <form onSubmit={handleRegister} className="space-y-4">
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
            autoComplete="new-password"
            placeholder="Minimum 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required={!USE_MOCKS}
          />
          <Button type="submit" fullWidth loading={loading}>
            {USE_MOCKS ? "Continue to Donor Onboarding" : "Register as Donor"}
          </Button>
          {!USE_MOCKS && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setNotice(null);
                setStep("confirm");
              }}
              className="block w-full text-center text-xs font-medium text-[#102D49] underline"
            >
              Already registered and need to verify your email?
            </button>
          )}
        </form>
      ) : (
        <form onSubmit={handleConfirm} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            autoComplete="email"
            placeholder="you@example.org"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label="Verification Code"
            inputMode="numeric"
            placeholder="6-digit code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <Button type="submit" fullWidth loading={loading}>
            Confirm & Continue to Sign In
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
              setError(null);
              setNotice(null);
              setStep("register");
            }}
            className="block w-full text-center text-xs font-medium text-[#52677C] hover:text-[#102D49] underline"
          >
            Back to registration
          </button>
        </form>
      )}

      <p className="mt-4 text-center text-xs text-[#52677C]">
        Already registered?{" "}
        <Link href="/login" className="font-semibold text-[#102D49] underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
