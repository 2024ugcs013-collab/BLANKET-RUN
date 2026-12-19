"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { confirmSignUp, signUp } from "aws-amplify/auth";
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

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
        router.push("/login");
      } else {
        setStep("confirm");
      }
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await confirmSignUp({
        username: email.trim().toLowerCase(),
        confirmationCode: code.trim(),
      });
      router.push("/login");
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setLoading(false);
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
              : `Enter the verification code sent to ${email}.`}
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
        </form>
      ) : (
        <form onSubmit={handleConfirm} className="space-y-4">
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
        </form>
      )}

      <p className="mt-4 text-center text-xs text-[#64748B]">
        Already registered?{" "}
        <Link href="/login" className="font-bold text-[#0F3D3E] underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
