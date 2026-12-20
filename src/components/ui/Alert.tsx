import React from "react";

export type AlertTone = "info" | "success" | "warning" | "error";

export interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

const TONE_STYLES: Record<AlertTone, string> = {
  info: "border-[#C6DAEB] bg-[#EDF4FA] text-[#102D49]",
  success: "border-[#BBF7D0] bg-[#F2FBF5] text-[#165532]",
  warning: "border-[#E6D4A7] bg-[#FBF7EC] text-[#6B4E16]",
  error: "border-[#F1C5C5] bg-[#FDF3F3] text-[#8A1F1F]",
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
      {title && <p className="font-semibold mb-0.5">{title}</p>}
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}
