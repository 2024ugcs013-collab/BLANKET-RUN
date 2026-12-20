"use client";

import React from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#102D49] text-white hover:bg-[#0B1F35] focus-visible:ring-[#102D49] shadow-[0_6px_16px_-6px_rgba(16,45,73,0.45),inset_0_1px_0_rgba(255,255,255,0.16)]",
  secondary:
    "bg-[#DCEAF5] text-[#102D49] border border-[#C6DAEB] hover:bg-[#CBE0F0] focus-visible:ring-[#102D49] shadow-[0_4px_12px_-6px_rgba(16,45,73,0.2),inset_0_1px_0_rgba(255,255,255,0.6)]",
  outline:
    "border border-[#102D49]/35 bg-white text-[#102D49] hover:border-[#102D49]/70 hover:bg-[#EDF4FA] focus-visible:ring-[#102D49] shadow-[0_2px_8px_-4px_rgba(16,45,73,0.12)]",
  ghost:
    "bg-transparent text-[#52677C] hover:bg-[#EDF4FA] hover:text-[#102D49] focus-visible:ring-[#102D49]",
  danger:
    "bg-[#B91C1C] text-white hover:bg-[#991B1B] focus-visible:ring-[#B91C1C] shadow-[0_6px_16px_-6px_rgba(185,28,28,0.4)]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[36px] px-3.5 py-1.5 text-xs rounded-lg",
  md: "min-h-[42px] px-4 py-2 text-sm rounded-xl",
  lg: "min-h-[48px] px-6 py-3 text-sm sm:text-base rounded-xl",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = "primary",
      size = "md",
      loading = false,
      fullWidth = false,
      disabled,
      className = "",
      children,
      type = "button",
      ...rest
    },
    ref
  ) {
    const isDisabled = Boolean(disabled || loading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={[
          "inline-flex items-center justify-center gap-2 font-medium transition-all duration-150 active:translate-y-[1px]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer whitespace-nowrap",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          fullWidth ? "w-full" : "",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      >
        {loading && (
          <svg
            className="h-4 w-4 animate-spin"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            />
          </svg>
        )}
        <span>{children}</span>
      </button>
    );
  }
);
