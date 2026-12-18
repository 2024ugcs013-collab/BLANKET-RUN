import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AmplifyProvider } from "@/components/auth/AmplifyProvider";
import { getAmplifyOutputsConfig } from "@/lib/amplify-server";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShelterSync — Real-Time Winter Relief Logistics",
  description:
    "Coordinating winter blanket, jacket, sweater, and sock donations from donors to night shelters across Delhi NCR with verified OTP handovers.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const initialConfig = getAmplifyOutputsConfig();

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF7F2] text-[#0F2C2E] antialiased">
        <AmplifyProvider initialConfig={initialConfig}>
          {children}
        </AmplifyProvider>
      </body>
    </html>
  );
}
