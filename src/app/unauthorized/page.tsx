"use client";

import React from "react";
import Link from "next/link";
import { getRoleHomeRoute } from "@/lib/auth-helpers";
import { useAuthRole } from "@/hooks/useAuthRole";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Snowfall } from "@/components/ui/Snowfall";

export default function UnauthorizedPage() {
  const { role } = useAuthRole();
  const home = role ? getRoleHomeRoute(role) : "/login";

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-[#F8FBFF] px-4 py-12">
      <Snowfall intensity="minimal" scope="fixed" tone="light" />
      <Card elevated className="relative z-20 max-w-md w-full text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#F1C5C5] bg-[#FDF3F3] text-[#991B1B] font-semibold text-lg">
          !
        </div>
        <h1 className="text-xl font-semibold text-[#102D49]">
          Access Restricted
        </h1>
        <p className="text-sm text-[#52677C] leading-relaxed">
          Your signed-in account does not have permission to view this role
          workspace.
        </p>
        <div className="flex flex-col sm:flex-row gap-2 pt-2 justify-center">
          <Link href={home}>
            <Button variant="primary" fullWidth>
              {role ? `Return to ${role} Home` : "Go to Sign In"}
            </Button>
          </Link>
          <Link href="/">
            <Button variant="outline" fullWidth>
              Back to ShelterSync
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
