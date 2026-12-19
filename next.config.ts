import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

function readOutputsJson(): string {
  const outputsPath = path.join(process.cwd(), "amplify_outputs.json");
  try {
    if (!fs.existsSync(outputsPath)) return "";
    const raw = fs.readFileSync(outputsPath, "utf8").trim();
    if (raw.length <= 2) return "";
    return JSON.stringify(JSON.parse(raw));
  } catch {
    return "";
  }
}

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_AMPLIFY_OUTPUTS:
      readOutputsJson() || process.env.NEXT_PUBLIC_AMPLIFY_OUTPUTS || "",
  },
};

export default nextConfig;