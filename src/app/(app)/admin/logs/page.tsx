"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/amplify-client";
import { parseDomainError } from "@/lib/auth-helpers";
import {
  formatIstDateTime,
  formatItemsSummary,
  toIstDateInput,
} from "@/lib/format";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { AdminLog } from "@/types/api";

function AdminLogsContent() {
  const today = toIstDateInput();
  const [mode, setMode] = useState<"day" | "range">("day");
  const [day, setDay] = useState(today);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result =
        mode === "day"
          ? await apiClient.getAdminLogsByDay({ date: day })
          : await apiClient.getAdminLogsRange({ startDate, endDate });
      setLogs(result);
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setLoading(false);
    }
  }, [mode, day, startDate, endDate]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const totalUnitsDispatched = logs.reduce((acc, l) => acc + l.totalUnits, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin"
            className="text-xs font-bold text-[#0F3D3E] hover:underline"
          >
            ← Back to Hub Overview
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold text-[#0F2C2E]">
            Verified Delivery Logs (IST)
          </h1>
          <p className="text-sm text-[#5B6472]">
            Audit trail of shelter handovers verified by 6-digit OTP.
          </p>
        </div>

        <div className="flex gap-1.5 rounded-xl border border-[#D6CCC0] bg-white p-1">
          <button
            type="button"
            onClick={() => setMode("day")}
            className={[
              "rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer",
              mode === "day"
                ? "bg-[#0F3D3E] text-white"
                : "text-[#475569] hover:bg-[#FAF7F2]",
            ].join(" ")}
          >
            Single Day
          </button>
          <button
            type="button"
            onClick={() => setMode("range")}
            className={[
              "rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer",
              mode === "range"
                ? "bg-[#0F3D3E] text-white"
                : "text-[#475569] hover:bg-[#FAF7F2]",
            ].join(" ")}
          >
            Date Range
          </button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          {mode === "day" ? (
            <div className="w-48">
              <Input
                label="Date (IST)"
                type="date"
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </div>
          ) : (
            <>
              <div className="w-44">
                <Input
                  label="Start Date (IST)"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="w-44">
                <Input
                  label="End Date (IST)"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </>
          )}
          <Button
            size="md"
            variant="secondary"
            loading={loading}
            onClick={() => void loadLogs()}
          >
            Load Logs
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 max-w-md">
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">
            Verified Deliveries
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F2C2E] tabular-nums">
            {logs.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">
            Units Dispatched
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#15803D] tabular-nums">
            {totalUnitsDispatched}
          </p>
        </Card>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <CardSkeleton lines={5} />
      ) : logs.length === 0 ? (
        <Card className="text-center py-10 text-sm text-[#64748B]">
          No verified deliveries recorded for the selected IST window.
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Dispatch Audit Table</CardTitle>
              <CardDescription>
                Sorted newest first in Indian Standard Time (IST).
              </CardDescription>
            </div>
          </CardHeader>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6DED3] text-xs uppercase text-[#64748B]">
                  <th className="py-2 pr-3">Delivered At (IST)</th>
                  <th className="py-2 px-2">Shelter</th>
                  <th className="py-2 px-2">Items</th>
                  <th className="py-2 px-2 text-right">Units</th>
                  <th className="py-2 px-2">Volunteer</th>
                  <th className="py-2 pl-2">Hub</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {logs.map((log) => (
                  <tr key={log.claimId}>
                    <td className="py-3 pr-3 text-xs font-medium text-[#1E293B] whitespace-nowrap">
                      {formatIstDateTime(log.deliveredAt)}
                    </td>
                    <td className="py-3 px-2 font-bold text-[#0F2C2E]">
                      {log.shelterName}
                    </td>
                    <td className="py-3 px-2 text-xs text-[#475569]">
                      {formatItemsSummary(log.items)}
                    </td>
                    <td className="py-3 px-2 text-right font-extrabold text-[#15803D] tabular-nums">
                      {log.totalUnits}
                    </td>
                    <td className="py-3 px-2 text-xs text-[#64748B]">
                      {log.volunteerId}
                    </td>
                    <td className="py-3 pl-2 text-xs text-[#64748B]">
                      {log.collectionPointId}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

export default function AdminLogsPage() {
  return (
    <RoleGuard allowedRoles={["Admin"]}>
      <AdminLogsContent />
    </RoleGuard>
  );
}
