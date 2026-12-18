"use client";

import { useCallback, useRef, useState } from "react";
import { parseDomainError } from "@/lib/auth-helpers";
import { IdempotencyKeyManager } from "@/lib/idempotency";
import type { AppDomainError } from "@/types/api";

export function useIdempotentMutation<
  TInput extends { idempotencyKey?: string },
  TResult,
>(mutationFn: (input: TInput) => Promise<TResult>) {
  const managerRef = useRef(new IdempotencyKeyManager());
  const [loading, setLoading] = useState(false);
  const [domainError, setDomainError] = useState<AppDomainError | null>(null);

  const clearError = useCallback(() => {
    setDomainError(null);
  }, []);

  const resetKey = useCallback(() => {
    managerRef.current.reset();
  }, []);

  const mutate = useCallback(
    async (
      input: Omit<TInput, "idempotencyKey">
    ): Promise<TResult | null> => {
      setLoading(true);
      setDomainError(null);
      const idempotencyKey = managerRef.current.getKeyForPayload(input);
      try {
        const result = await mutationFn({
          ...input,
          idempotencyKey,
        } as TInput);
        managerRef.current.reset();
        return result;
      } catch (err) {
        setDomainError(parseDomainError(err));
        return null;
      } finally {
        setLoading(false);
      }
    },
    [mutationFn]
  );

  return {
    mutate,
    loading,
    error: domainError?.message ?? null,
    domainError,
    clearError,
    resetKey,
  };
}
