import React from "react";
import { ITEM_META } from "@/lib/constants";
import { formatRelativeTime } from "@/lib/format";
import { Card } from "@/components/ui/Card";
import type { Stock } from "@/types/api";

export interface StockSummaryCardProps {
  stock: Stock;
  action?: React.ReactNode;
}

export function StockSummaryCard({ stock, action }: StockSummaryCardProps) {
  const meta = ITEM_META[stock.itemType];
  const total = Math.max(1, stock.totalReceived);
  const availPct = Math.round((stock.availableQuantity / total) * 100);
  const resPct = Math.round((stock.reservedQuantity / total) * 100);

  return (
    <Card className="flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            {meta.label}
          </p>
          <p className="mt-0.5 text-2xl font-extrabold text-[#0F2C2E]">
            {stock.availableQuantity}{" "}
            <span className="text-sm font-medium text-[#64748B]">available</span>
          </p>
        </div>
        {action}
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE8DC] flex">
        <div
          className="bg-[#15803D] transition-all"
          style={{ width: `${availPct}%` }}
          title={`Available: ${stock.availableQuantity}`}
        />
        <div
          className="bg-[#D97706] transition-all"
          style={{ width: `${resPct}%` }}
          title={`Reserved: ${stock.reservedQuantity}`}
        />
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-lg bg-[#FAF7F2] px-2.5 py-1.5">
          <p className="text-[#64748B]">Reserved</p>
          <p className="font-bold text-[#B45309]">{stock.reservedQuantity}</p>
        </div>
        <div className="rounded-lg bg-[#FAF7F2] px-2.5 py-1.5">
          <p className="text-[#64748B]">Dispatched</p>
          <p className="font-bold text-[#0F3D3E]">{stock.dispatchedQuantity}</p>
        </div>
        <div className="rounded-lg bg-[#FAF7F2] px-2.5 py-1.5">
          <p className="text-[#64748B]">Received</p>
          <p className="font-bold text-[#1E293B]">{stock.totalReceived}</p>
        </div>
      </div>

      {stock.updatedAt && (
        <p className="text-[11px] text-[#64748B]">
          Updated {formatRelativeTime(stock.updatedAt)}
        </p>
      )}
    </Card>
  );
}
