"use client";

import React from "react";
import Link from "next/link";
import { getRoleHomeRoute } from "@/lib/auth-helpers";
import { useAuthRole } from "@/hooks/useAuthRole";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function UnauthorizedPage() {
  const { role } = useAuthRole();
  const home = role ? getRoleHomeRoute(role) : "/login";

  return (
    <div className="page-surface flex min-h-screen items-center justify-center bg-transparent px-4 py-12">
      <Card className="max-w-md w-full text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF2F2] text-[#DC2626] font-black text-lg">
          !
        </div>
        <h1 className="text-xl font-extrabold text-[#0F2C2E]">
          Access Restricted
        </h1>
        <p className="text-sm text-[#5B6472]">
          Your signed-in account does not have permission to view this role
          workspace.
        </p>
        <div className="flex flex-col sm:flex-row gap-2 pt-2 justify-center">
          <Link href={home}>
            <Button variant="secondary" fullWidth>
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
