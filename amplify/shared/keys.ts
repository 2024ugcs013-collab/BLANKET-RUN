const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function toIstDateKey(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export const keys = {
  cp: (id: string) => ({ PK: `CP#${id}`, SK: "METADATA" }),
  stock: (cpId: string, item: string) => ({ PK: `CP#${cpId}`, SK: `STOCK#${item}` }),
  shelter: (id: string) => ({ PK: `SHELTER#${id}`, SK: "METADATA" }),
  request: (shelterId: string, reqId: string) => ({ PK: `SHELTER#${shelterId}`, SK: `REQ#${reqId}` }),
  volunteer: (id: string) => ({ PK: `VOL#${id}`, SK: "METADATA" }),
  donor: (id: string) => ({ PK: `DONOR#${id}`, SK: "METADATA" }),
  pickup: (donorId: string, pickupId: string) => ({ PK: `DONOR#${donorId}`, SK: `PICKUP#${pickupId}` }),
  claim: (claimId: string) => ({ PK: `CLAIM#${claimId}`, SK: "METADATA" }),
  adminLog: (iso: string, claimId: string) => ({ PK: `LOG#${toIstDateKey(iso)}`, SK: `${iso}#${claimId}` }),
  idemp: (op: string, key: string) => ({ PK: `IDEMP#${op}#${key}`, SK: "METADATA" }),
  notif: (sub: string, refId: string) => ({ PK: `NOTIF#${sub}`, SK: `OTP#${refId}` }),
};