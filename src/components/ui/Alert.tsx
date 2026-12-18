import React from "react";

export type AlertTone = "info" | "success" | "warning" | "error";

export interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

const TONE_STYLES: Record<AlertTone, string> = {
  info: "border-[#BAE6FD] bg-[#F0F9FF] text-[#0C4A6E]",
  success: "border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]",
  warning: "border-[#FDE68A] bg-[#FFFBEB] text-[#78350F]",
  error: "border-[#FECACA] bg-[#FEF2F2] text-[#7F1D1D]",
};

export function Alert({
  tone = "info",
  title,
  children,
  className = "",
}: AlertProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={[
        "rounded-xl border px-4 py-3 text-sm",
        TONE_STYLES[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {title && <p className="font-bold mb-0.5">{title}</p>}
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}
