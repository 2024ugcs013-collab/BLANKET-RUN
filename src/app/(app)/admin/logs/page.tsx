"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { AdminLog, AdminLogType } from "@/types/api";

type LogFilter = "ALL" | AdminLogType;

function getLogType(log: AdminLog): AdminLogType {
  if (log.logType === "PICKUP_VERIFIED" || log.pickupId) {
    return "PICKUP_VERIFIED";
  }
  return "DELIVERY_VERIFIED";
}

function getLogTimestamp(log: AdminLog): string {
  return log.verifiedAt || log.deliveredAt;
}

function getLogRefId(log: AdminLog): string {
  return log.refId || log.pickupId || log.claimId || "—";
}

function AdminLogsContent() {
  const today = toIstDateInput();
  const [mode, setMode] = useState<"day" | "range">("day");
  const [typeFilter, setTypeFilter] = useState<LogFilter>("ALL");
  const [day, setDay] = useState(today);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AdminLog | null>(null);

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

  const pickupCount = useMemo(
    () => logs.filter((l) => getLogType(l) === "PICKUP_VERIFIED").length,
    [logs]
  );
  const deliveryCount = useMemo(
    () => logs.filter((l) => getLogType(l) === "DELIVERY_VERIFIED").length,
    [logs]
  );
  const filteredLogs = useMemo(() => {
    if (typeFilter === "ALL") return logs;
    return logs.filter((l) => getLogType(l) === typeFilter);
  }, [logs, typeFilter]);

  const totalUnitsLogged = useMemo(
    () => filteredLogs.reduce((acc, l) => acc + (l.totalUnits || 0), 0),
    [filteredLogs]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin"
            className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
          >
            ← Back to Hub Overview
          </Link>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Verified Delivery Logs (IST)
          </h1>
          <p className="mt-1 text-sm text-[#DCEAF5]/85">
            Audit trail of shelter handovers verified by 6-digit OTP.
          </p>
        </div>

        <div className="flex gap-1.5 rounded-xl border border-[#D8E3EC] bg-white p-1">
          <button
            type="button"
            onClick={() => setMode("day")}
            className={[
              "rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors",
              mode === "day"
                ? "bg-[#102D49] text-white"
                : "text-[#52677C] hover:bg-[#EDF4FA] hover:text-[#102D49]",
            ].join(" ")}
          >
            Single Day
          </button>
          <button
            type="button"
            onClick={() => setMode("range")}
            className={[
              "rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors",
              mode === "range"
                ? "bg-[#102D49] text-white"
                : "text-[#52677C] hover:bg-[#EDF4FA] hover:text-[#102D49]",
            ].join(" ")}
          >
            Date Range
          </button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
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

          <div className="flex gap-1.5 rounded-xl border border-[#D6CCC0] bg-[#FAF7F2] p-1">
            {(
              [
                { value: "ALL", label: `All (${logs.length})` },
                { value: "PICKUP_VERIFIED", label: `Pickups (${pickupCount})` },
                {
                  value: "DELIVERY_VERIFIED",
                  label: `Deliveries (${deliveryCount})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTypeFilter(opt.value)}
                className={[
                  "rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer",
                  typeFilter === opt.value
                    ? "bg-[#0F3D3E] text-white"
                    : "text-[#475569] hover:bg-white",
                ].join(" ")}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 max-w-md">
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Verified Deliveries
          </p>
          <p className="mt-1.5 text-2xl font-semibold text-[#102D49] tabular-nums">
            {logs.length}
          </p>
        </Card>
        <Card className="p-4 sm:p-5 bg-[#DCEAF5]/90 border-white/60">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Units Dispatched
          </p>
          <p className="mt-1.5 text-2xl font-semibold text-[#102D49] tabular-nums">
            {totalUnitsDispatched}
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">
            Pickups Verified
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#C2410C] tabular-nums">
            {pickupCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">
            Deliveries Verified
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F3D3E] tabular-nums">
            {deliveryCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">
            Units Logged
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#15803D] tabular-nums">
            {totalUnitsLogged}
          </p>
        </Card>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <CardSkeleton lines={5} />
      ) : logs.length === 0 ? (
        <Card className="text-center py-10 text-sm text-[#52677C] border-dashed border-white/60 bg-white/88">
          No verified deliveries recorded for the selected IST window.
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Verification Audit Table</CardTitle>
              <CardDescription>
                Sorted newest first in Indian Standard Time (IST). Click Details
                on any row to inspect the full logged payload.
              </CardDescription>
            </div>
          </CardHeader>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6DED3] text-xs uppercase text-[#64748B]">
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 px-2">Verified At (IST)</th>
                  <th className="py-2 px-2">Ref ID</th>
                  <th className="py-2 px-2">Location / Party</th>
                  <th className="py-2 px-2">Items</th>
                  <th className="py-2 px-2 text-right">Units</th>
                  <th className="py-2 px-2">Volunteer</th>
                  <th className="py-2 px-2">Hub</th>
                  <th className="py-2 pl-2 text-right">Record</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {filteredLogs.map((log) => {
                  const type = getLogType(log);
                  const isPickup = type === "PICKUP_VERIFIED";
                  const refId = getLogRefId(log);
                  const ts = getLogTimestamp(log);
                  return (
                    <tr key={`${type}-${refId}-${ts}`}>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className={[
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold",
                            isPickup
                              ? "bg-[#FFF7ED] text-[#C2410C] border border-[#FDBA74]"
                              : "bg-[#ECFDF5] text-[#15803D] border border-[#86EFAC]",
                          ].join(" ")}
                        >
                          {isPickup ? "Pickup" : "Delivery"}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-xs font-medium text-[#1E293B] whitespace-nowrap">
                        {formatIstDateTime(ts)}
                      </td>
                      <td className="py-3 px-2 text-xs font-mono font-semibold text-[#0F2C2E] whitespace-nowrap">
                        {refId}
                      </td>
                      <td className="py-3 px-2 text-xs">
                        {isPickup ? (
                          <div>
                            <p className="font-bold text-[#0F2C2E]">
                              Donor: {log.donorId || "—"}
                            </p>
                            <p className="text-[#64748B] truncate max-w-[200px]">
                              {log.pickupAddress || "—"}
                            </p>
                          </div>
                        ) : (
                          <div>
                            <p className="font-bold text-[#0F2C2E]">
                              {log.shelterName || log.shelterId || "—"}
                            </p>
                            {log.requestId && (
                              <p className="text-[#64748B] font-mono">
                                {log.requestId}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-2 text-xs text-[#475569]">
                        {formatItemsSummary(log.items)}
                      </td>
                      <td className="py-3 px-2 text-right font-extrabold text-[#15803D] tabular-nums">
                        {log.totalUnits}
                      </td>
                      <td className="py-3 px-2 text-xs text-[#64748B] font-mono">
                        {log.volunteerId}
                      </td>
                      <td className="py-3 px-2 text-xs text-[#64748B]">
                        {log.collectionPointName || log.collectionPointId}
                      </td>
                      <td className="py-3 pl-2 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedLog(log)}
                        >
                          Details
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={
          selectedLog
            ? `${getLogType(selectedLog) === "PICKUP_VERIFIED" ? "Pickup" : "Delivery"} Log Details`
            : "Log Details"
        }
        description={
          selectedLog
            ? `Ref ${getLogRefId(selectedLog)} · Verified ${formatIstDateTime(getLogTimestamp(selectedLog))}`
            : undefined
        }
        footer={
          <Button variant="primary" size="sm" onClick={() => setSelectedLog(null)}>
            Close
          </Button>
        }
      >
        {selectedLog && (
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Log Type</dt>
              <dd className="mt-0.5 font-bold text-[#0F2C2E]">
                {getLogType(selectedLog)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Status</dt>
              <dd className="mt-0.5 font-bold text-[#15803D]">
                {selectedLog.status || "VERIFIED"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Reference ID</dt>
              <dd className="mt-0.5 font-mono text-xs text-[#0F2C2E]">
                {getLogRefId(selectedLog)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">OTP Verified</dt>
              <dd className="mt-0.5 font-semibold text-[#15803D]">
                {selectedLog.otpVerified === false ? "No" : "Yes"}
              </dd>
            </div>
            {selectedLog.donorId && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Donor ID</dt>
                <dd className="mt-0.5 font-mono text-xs text-[#1E293B]">
                  {selectedLog.donorId}
                </dd>
              </div>
            )}
            {selectedLog.pickupAddress && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Pickup Address</dt>
                <dd className="mt-0.5 text-[#1E293B]">{selectedLog.pickupAddress}</dd>
              </div>
            )}
            {selectedLog.availabilitySlot && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Availability Slot</dt>
                <dd className="mt-0.5 text-[#1E293B]">{selectedLog.availabilitySlot}</dd>
              </div>
            )}
            {selectedLog.shelterName && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Shelter</dt>
                <dd className="mt-0.5 font-semibold text-[#0F2C2E]">
                  {selectedLog.shelterName}
                </dd>
              </div>
            )}
            {selectedLog.requestId && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Shelter Request ID</dt>
                <dd className="mt-0.5 font-mono text-xs text-[#1E293B]">
                  {selectedLog.requestId}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Volunteer ID</dt>
              <dd className="mt-0.5 font-mono text-xs text-[#1E293B]">
                {selectedLog.volunteerId}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Collection Hub</dt>
              <dd className="mt-0.5 text-xs text-[#1E293B]">
                {selectedLog.collectionPointName
                  ? `${selectedLog.collectionPointName} (${selectedLog.collectionPointId})`
                  : selectedLog.collectionPointId}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Verified Items</dt>
              <dd className="mt-0.5 font-bold text-[#0F2C2E]">
                {formatItemsSummary(selectedLog.items)} ({selectedLog.totalUnits} units)
              </dd>
            </div>
            {selectedLog.requestCreatedAt && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Request Created</dt>
                <dd className="mt-0.5 text-xs text-[#1E293B]">
                  {formatIstDateTime(selectedLog.requestCreatedAt)}
                </dd>
              </div>
            )}
            {selectedLog.acceptedAt && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Accepted At</dt>
                <dd className="mt-0.5 text-xs text-[#1E293B]">
                  {formatIstDateTime(selectedLog.acceptedAt)}
                </dd>
              </div>
            )}
            {selectedLog.pickedUpAt && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Picked Up From Hub</dt>
                <dd className="mt-0.5 text-xs text-[#1E293B]">
                  {formatIstDateTime(selectedLog.pickedUpAt)}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Verified At (IST)</dt>
              <dd className="mt-0.5 text-xs font-semibold text-[#15803D]">
                {formatIstDateTime(getLogTimestamp(selectedLog))}
              </dd>
            </div>
            {typeof selectedLog.lat === "number" && typeof selectedLog.lng === "number" && (
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-[#64748B]">Coordinates</dt>
                <dd className="mt-0.5 font-mono text-xs text-[#1E293B]">
                  {selectedLog.lat.toFixed(5)}, {selectedLog.lng.toFixed(5)}
                </dd>
              </div>
            )}
          </dl>
        )}
      </Modal>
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
