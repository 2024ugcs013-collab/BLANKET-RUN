"use client";

import { useCallback, useMemo } from "react";
import { apiClient } from "@/lib/amplify-client";
import { ITEM_TYPES } from "@/lib/constants";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import type { ItemType, Stock } from "@/types/api";

export function useStock(collectionPointId?: string | null) {
  const channel = collectionPointId
    ? (`cp:${collectionPointId}:stock` as const)
    : null;

  const fetcher = useCallback(async () => {
    if (!collectionPointId) return [];
    return apiClient.getCollectionPointStock({ collectionPointId });
  }, [collectionPointId]);

  const { data, loading, refreshing, error, lastUpdatedAt, refresh } =
    useRealtimeChannel<Stock[]>(channel, fetcher, {
      enabled: Boolean(collectionPointId),
      initialData: [],
    });

  const stockList = useMemo(() => {
    const map = new Map<ItemType, Stock>();
    for (const s of data || []) {
      map.set(s.itemType, s);
    }
    return ITEM_TYPES.map(
      (itemType) =>
        map.get(itemType) || {
          collectionPointId: collectionPointId || "",
          itemType,
          totalReceived: 0,
          availableQuantity: 0,
          reservedQuantity: 0,
          dispatchedQuantity: 0,
          updatedAt: "",
        }
    );
  }, [data, collectionPointId]);

  const stockByItem = useMemo(() => {
    const record = {} as Record<ItemType, Stock>;
    for (const s of stockList) {
      record[s.itemType] = s;
    }
    return record;
  }, [stockList]);

  const totals = useMemo(() => {
    return stockList.reduce(
      (acc, item) => ({
        available: acc.available + item.availableQuantity,
        reserved: acc.reserved + item.reservedQuantity,
        dispatched: acc.dispatched + item.dispatchedQuantity,
        totalReceived: acc.totalReceived + item.totalReceived,
      }),
      { available: 0, reserved: 0, dispatched: 0, totalReceived: 0 }
    );
  }, [stockList]);

  return {
    stockList,
    stockByItem,
    totals,
    loading,
    refreshing,
    error,
    lastUpdatedAt,
    refresh,
  };
}
