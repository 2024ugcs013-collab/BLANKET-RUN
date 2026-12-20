"use client";

import React from "react";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  options?: SelectOption[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    { label, hint, error, options, id, className = "", children, ...rest },
    ref
  ) {
    const generatedId = React.useId();
    const selectId = id || generatedId;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-sm font-medium text-[#102D49]"
          >
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error)}
          className={[
            "w-full min-h-[42px] rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#102D49]",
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
        >
          {options
            ? options.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  disabled={opt.disabled}
                  className="bg-white text-[#102D49]"
                >
                  {opt.label}
                </option>
              ))
            : children}
        </select>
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
