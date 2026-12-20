"use client";

import React from "react";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input({ label, hint, error, id, className = "", ...rest }, ref) {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-[#102D49]"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          className={[
            "w-full min-h-[42px] rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#102D49] placeholder:text-[#8DA2B5]",
            "transition-colors focus:outline-none focus:ring-2",
            error
              ? "border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/20"
              : "border-[#D8E3EC] focus:border-[#102D49] focus:ring-[#102D49]/15",
            "disabled:bg-[#EDF4FA] disabled:text-[#52677C]",
            className,
          ]
            .filter(Boolean)
            .join(" ")}
          {...rest}
        />
        {error ? (
          <p className="text-xs font-medium text-[#B91C1C]" role="alert">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-[#52677C]">{hint}</p>
        ) : null}
      </div>
    );
  }
);
