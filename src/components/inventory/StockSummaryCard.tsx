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
    <Card className="flex flex-col justify-between gap-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            {meta.label}
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#102D49] tabular-nums">
            {stock.availableQuantity}{" "}
            <span className="text-sm font-normal text-[#52677C]">available</span>
          </p>
        </div>
        {action}
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EDF4FA] flex">
        <div
          className="bg-[#102D49] transition-all"
          style={{ width: `${availPct}%` }}
          title={`Available: ${stock.availableQuantity}`}
        />
        <div
          className="bg-[#7EA6CA] transition-all"
          style={{ width: `${resPct}%` }}
          title={`Reserved: ${stock.reservedQuantity}`}
        />
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-lg bg-[#EDF4FA] px-2.5 py-1.5 border border-[#D8E3EC]/60">
          <p className="text-[#52677C]">Reserved</p>
          <p className="font-semibold text-[#102D49] tabular-nums">
            {stock.reservedQuantity}
          </p>
        </div>
        <div className="rounded-lg bg-[#EDF4FA] px-2.5 py-1.5 border border-[#D8E3EC]/60">
          <p className="text-[#52677C]">Dispatched</p>
          <p className="font-semibold text-[#102D49] tabular-nums">
            {stock.dispatchedQuantity}
          </p>
        </div>
        <div className="rounded-lg bg-[#EDF4FA] px-2.5 py-1.5 border border-[#D8E3EC]/60">
          <p className="text-[#52677C]">Received</p>
          <p className="font-semibold text-[#102D49] tabular-nums">
            {stock.totalReceived}
          </p>
        </div>
      </div>

      {stock.updatedAt && (
        <p className="text-[11px] text-[#52677C]">
          Updated {formatRelativeTime(stock.updatedAt)}
        </p>
      )}
    </Card>
  );
}
