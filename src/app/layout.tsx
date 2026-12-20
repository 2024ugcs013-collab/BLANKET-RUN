import type { Metadata } from "next";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { AmplifyProvider } from "@/components/auth/AmplifyProvider";
import { getAmplifyOutputsConfig } from "@/lib/amplify-server";
import { SiteEffects } from "@/components/ui/SiteEffects";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShelterSync — Real-Time Winter Relief Logistics",
  description:
    "Coordinating winter blanket, jacket, sweater, and sock donations from donors to night shelters across Delhi NCR with verified OTP handovers.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Ensure pages read runtime amplify_outputs.json / env vars per request rather than baking null during static build.
  await connection();
  const initialConfig = getAmplifyOutputsConfig();

  return (
    <html lang="en">
      <body className="relative isolate min-h-screen bg-[#07192D] text-[#F8FAFC] antialiased">
        <AmplifyProvider initialConfig={initialConfig}>
          <SiteEffects />
          <div className="relative min-h-screen">{children}</div>
        </AmplifyProvider>
      </body>
    </html>
  );
}
