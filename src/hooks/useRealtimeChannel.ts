"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { POLL_INTERVAL_MS, USE_MOCKS } from "@/lib/constants";
import { getAmplifyDataClient } from "@/lib/amplify-client";
import { parseDomainError } from "@/lib/auth-helpers";
import type { RealtimeChannel } from "@/types/api";

export interface UseRealtimeChannelOptions<T> {
  intervalMs?: number;
  enabled?: boolean;
  initialData?: T;
}

export function useRealtimeChannel<T>(
  channel: RealtimeChannel | null,
  fetcher: () => Promise<T>,
  options: UseRealtimeChannelOptions<T> = {}
) {
  const { intervalMs = POLL_INTERVAL_MS, enabled = true, initialData } = options;
  const [data, setData] = useState<T | undefined>(initialData);
  const [loading, setLoading] = useState<boolean>(enabled && Boolean(channel));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const runFetch = useCallback(
    async (isInitial = false) => {
      if (!channel || !enabled) return;
      if (isInitial) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      try {
        const result = await fetcherRef.current();
        if (!mountedRef.current) return;
        setData(result);
        setError(null);
        setLastUpdatedAt(Date.now());
      } catch (err) {
        if (!mountedRef.current) return;
        setError(parseDomainError(err).message);
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [channel, enabled]
  );

  useEffect(() => {
    if (!channel || !enabled) {
      setLoading(false);
      return;
    }

    void runFetch(true);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void runFetch(false);
      }
    }, intervalMs);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void runFetch(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    let subscription: { unsubscribe?: () => void } | null = null;
    if (!USE_MOCKS) {
      try {
        const client = getAmplifyDataClient() as unknown as {
          subscriptions?: {
            onEvent?: (args: { channel: string }) => {
              subscribe: (observer: {
                next: () => void;
                error?: (err: unknown) => void;
              }) => { unsubscribe: () => void };
            };
          };
        };
        subscription =
          client.subscriptions?.onEvent?.({ channel })?.subscribe({
            next: () => {
              if (mountedRef.current) void runFetch(false);
            },
            error: () => {
              // Interval polling and visibility refresh continue as fallback
            },
          }) ?? null;
      } catch {
        // Ignore if AppSync subscriptions are unavailable
      }
    }

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
      subscription?.unsubscribe?.();
    };
  }, [channel, enabled, intervalMs, runFetch]);

  const refresh = useCallback(() => runFetch(false), [runFetch]);

  return {
    channel,
    data,
    loading,
    refreshing,
    error,
    lastUpdatedAt,
    refresh,
  };
}
