import React from "react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
  elevated?: boolean;
}

export function Card({
  padded = true,
  elevated = false,
  className = "",
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={[
        "rounded-2xl border border-[#D8E3EC] bg-white transition-[box-shadow,border-color,transform] duration-200",
        elevated
          ? "shadow-[0_18px_42px_-16px_rgba(16,45,73,0.16),0_2px_6px_rgba(16,45,73,0.04)]"
          : "shadow-[0_8px_24px_-14px_rgba(16,45,73,0.12),0_1px_3px_rgba(16,45,73,0.03)]",
        padded ? "p-4 sm:p-6" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={[
        "flex flex-wrap items-start justify-between gap-3 border-b border-[#EDF4FA] pb-3.5 mb-4",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={[
        "text-base sm:text-lg font-semibold tracking-tight text-[#102D49]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </h3>
  );
}

export function CardDescription({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={["text-xs sm:text-sm text-[#52677C] mt-0.5 leading-relaxed", className]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </p>
  );
}
