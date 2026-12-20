"use client";

import React, { useEffect, useRef, useState } from "react";
import { OTP_CONFIG } from "@/lib/constants";
import { formatCountdown } from "@/lib/format";
import { Button } from "@/components/ui/Button";

export interface OtpInputProps {
  value: string;
  onChange: (otp: string) => void;
  expiresAtMs?: number | null;
  resendCount?: number;
  attemptsRemaining?: number;
  onResend?: () => Promise<void> | void;
  resendLoading?: boolean;
  disabled?: boolean;
  error?: string | null;
}

export function OtpInput({
  value,
  onChange,
  expiresAtMs,
  resendCount = 0,
  attemptsRemaining = OTP_CONFIG.maxAttempts,
  onResend,
  resendLoading = false,
  disabled = false,
  error,
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAtMs) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [expiresAtMs]);

  const countdown = expiresAtMs ? formatCountdown(expiresAtMs, nowMs) : null;
  const digits = Array.from({ length: OTP_CONFIG.length }).map(
    (_, idx) => value[idx] ?? ""
  );

  const setDigitAt = (index: number, char: string) => {
    const clean = char.replace(/\D/g, "");
    if (!clean) {
      const next = digits.map((d, i) => (i === index ? "" : d)).join("");
      onChange(next);
      return;
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, OTP_CONFIG.length);
      onChange(pasted);
      const focusIdx = Math.min(pasted.length, OTP_CONFIG.length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const updated = [...digits];
    updated[index] = clean;
    onChange(updated.join(""));
    if (index < OTP_CONFIG.length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#D8E3EC] bg-[#EDF4FA]/65 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[#102D49]">
            Enter 6-Digit Handover OTP
          </p>
          <p className="text-xs text-[#52677C]">
            Ask the recipient for the code shown on their ShelterSync screen.
          </p>
        </div>
        {countdown && (
          <span
            className={[
              "rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums",
              countdown.expired
                ? "border-[#F1C5C5] bg-[#FDF3F3] text-[#8A1F1F]"
                : "border-[#C6DAEB] bg-white text-[#102D49]",
            ].join(" ")}
          >
            {countdown.expired ? "OTP Expired" : `Expires in ${countdown.label}`}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 max-w-sm">
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={OTP_CONFIG.length}
            disabled={disabled}
            value={digit}
            aria-label={`OTP digit ${index + 1}`}
            onChange={(e) => setDigitAt(index, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digit && index > 0) {
                inputRefs.current[index - 1]?.focus();
              }
            }}
            className="h-12 w-11 sm:h-13 sm:w-12 rounded-xl border border-[#D8E3EC] bg-white text-center text-lg font-semibold text-[#102D49] tabular-nums focus:border-[#102D49] focus:outline-none focus:ring-2 focus:ring-[#102D49]/15 disabled:bg-[#EDF4FA]"
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52677C]">
        <span>
          Attempts left: <strong className="text-[#102D49]">{attemptsRemaining}</strong> /{" "}
          {OTP_CONFIG.maxAttempts} · Resends: <strong>{resendCount}</strong> /{" "}
          {OTP_CONFIG.maxResends}
        </span>

        {onResend && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            loading={resendLoading}
            disabled={disabled || resendCount >= OTP_CONFIG.maxResends}
            onClick={onResend}
          >
            {resendCount >= OTP_CONFIG.maxResends ? "Resend limit reached" : "Resend OTP"}
          </Button>
        )}
      </div>

      {error && (
        <p className="text-xs font-medium text-[#B91C1C]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
