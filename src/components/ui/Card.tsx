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
        "rounded-2xl border border-white/55 bg-white/92 backdrop-blur-xl transition-[box-shadow,border-color,transform] duration-200",
        elevated
          ? "shadow-[0_24px_56px_-20px_rgba(5,16,28,0.55),inset_0_1px_0_rgba(255,255,255,0.75)]"
          : "shadow-[0_14px_34px_-18px_rgba(5,16,28,0.42),inset_0_1px_0_rgba(255,255,255,0.65)]",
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
        "flex flex-wrap items-start justify-between gap-3 border-b border-[#D8E3EC]/80 pb-3.5 mb-4",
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
