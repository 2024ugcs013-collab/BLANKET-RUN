"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthRole } from "@/hooks/useAuthRole";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { UserRole } from "@/types/api";

export interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const router = useRouter();
  const { user, role, loading } = useAuthRole();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!role) {
      router.replace("/onboarding");
      return;
    }
    if (!allowedRoles.includes(role)) {
      router.replace("/unauthorized");
    }
  }, [loading, user, role, allowedRoles, router]);

  if (loading || !user || !role || !allowedRoles.includes(role)) {
    return (
      <div className="space-y-4 py-6">
        <CardSkeleton lines={2} />
        <CardSkeleton lines={4} />
      </div>
    );
  }

  return <>{children}</>;
}
