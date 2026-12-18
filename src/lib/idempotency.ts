export function generateIdempotencyKey(): string {
  if (
    typeof globalThis !== "undefined" &&
    globalThis.crypto &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  const rand = () =>
    Math.floor((1 + Math.random()) * 0x10000)
      .toString(16)
      .substring(1);
  return `${rand()}${rand()}-${rand()}-4${rand().slice(1)}-${rand()}-${rand()}${rand()}${rand()}`;
}

export function canonicalPayloadSignature(payload: unknown): string {
  if (payload === null || typeof payload !== "object") {
    return JSON.stringify(payload);
  }
  if (Array.isArray(payload)) {
    return `[${payload.map(canonicalPayloadSignature).join(",")}]`;
  }
  const record = payload as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  return `{${sortedKeys
    .map((k) => `${JSON.stringify(k)}:${canonicalPayloadSignature(record[k])}`)
    .join(",")}}`;
}

export class IdempotencyKeyManager {
  private currentKey: string | null = null;
  private lastSignature: string | null = null;

  getKeyForPayload(payload: unknown): string {
    const signature = canonicalPayloadSignature(payload);
    if (!this.currentKey || this.lastSignature !== signature) {
      this.currentKey = generateIdempotencyKey();
      this.lastSignature = signature;
    }
    return this.currentKey;
  }

  reset(): void {
    this.currentKey = null;
    this.lastSignature = null;
  }
}
