"use client";

import React from "react";
import { ITEM_META, ITEM_TYPES } from "@/lib/constants";
import { sumItems } from "@/lib/format";
import type { ItemType } from "@/types/api";

export interface ItemLineEditorProps {
  value: Record<string, number>;
  onChange: (next: Record<string, number>) => void;
  maxByItem?: Partial<Record<ItemType, number>>;
  allowedItems?: readonly ItemType[];
  disabled?: boolean;
  error?: string;
  helperLabel?: string;
}

export function ItemLineEditor({
  value,
  onChange,
  maxByItem,
  allowedItems = ITEM_TYPES,
  disabled = false,
  error,
  helperLabel,
}: ItemLineEditorProps) {
  const total = sumItems(value);

  const updateItem = (itemType: ItemType, nextQty: number) => {
    const max = maxByItem?.[itemType];
    const bounded = Math.max(
      0,
      max !== undefined ? Math.min(max, nextQty) : nextQty
    );
    const updated = { ...value };
    if (bounded <= 0) {
      delete updated[itemType];
    } else {
      updated[itemType] = bounded;
    }
    onChange(updated);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-[#1E293B]">
          {helperLabel || "Winter Essentials"}
        </span>
        <span className="rounded-full bg-[#F5EFE6] px-3 py-1 text-xs font-bold text-[#0F3D3E]">
          Total: {total} {total === 1 ? "unit" : "units"}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {allowedItems.map((itemType) => {
          const meta = ITEM_META[itemType];
          const qty = value[itemType] ?? 0;
          const max = maxByItem?.[itemType];

          return (
            <div
              key={itemType}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#E6DED3] bg-[#FAF7F2]/60 p-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0F2C2E]">
                  {meta.pluralLabel}
                </p>
                <p className="text-xs text-[#64748B] truncate">
                  {max !== undefined ? `Max ${max} ${meta.unitLabel}` : meta.description}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={disabled || qty <= 0}
                  onClick={() => updateItem(itemType, qty - 1)}
                  aria-label={`Decrease ${meta.label}`}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D6CCC0] bg-white text-base font-bold text-[#0F2C2E] hover:bg-[#F5EFE6] disabled:opacity-40 cursor-pointer"
                >
                  −
                </button>
                <input
                  type="number"
                  min={0}
                  max={max}
                  inputMode="numeric"
                  disabled={disabled}
                  value={qty === 0 ? "" : qty}
                  placeholder="0"
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value || "0", 10);
                    updateItem(itemType, Number.isNaN(parsed) ? 0 : parsed);
                  }}
                  aria-label={`${meta.pluralLabel} quantity`}
                  className="h-10 w-14 rounded-lg border border-[#D6CCC0] bg-white text-center text-sm font-bold text-[#0F172A] focus:border-[#0F3D3E] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={disabled || (max !== undefined && qty >= max)}
                  onClick={() => updateItem(itemType, qty + 1)}
                  aria-label={`Increase ${meta.label}`}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D6CCC0] bg-white text-base font-bold text-[#0F2C2E] hover:bg-[#F5EFE6] disabled:opacity-40 cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {error && (
        <p className="text-xs font-medium text-[#DC2626]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
