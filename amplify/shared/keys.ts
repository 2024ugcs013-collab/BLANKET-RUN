export const keys = {
  cp: (id: string) => ({ PK: `CP#${id}`, SK: "METADATA" }),
  stock: (cpId: string, item: string) => ({ PK: `CP#${cpId}`, SK: `STOCK#${item}` }),
  shelter: (id: string) => ({ PK: `SHELTER#${id}`, SK: "METADATA" }),
  request: (shelterId: string, reqId: string) => ({ PK: `SHELTER#${shelterId}`, SK: `REQ#${reqId}` }),
  volunteer: (id: string) => ({ PK: `VOL#${id}`, SK: "METADATA" }),
  donor: (id: string) => ({ PK: `DONOR#${id}`, SK: "METADATA" }),
  pickup: (donorId: string, pickupId: string) => ({ PK: `DONOR#${donorId}`, SK: `PICKUP#${pickupId}` }),
  claim: (claimId: string) => ({ PK: `CLAIM#${claimId}`, SK: "METADATA" }),
  adminLog: (iso: string, claimId: string) => ({ PK: `LOG#${iso.slice(0, 10)}`, SK: `${iso}#${claimId}` }),
  idemp: (op: string, key: string) => ({ PK: `IDEMP#${op}#${key}`, SK: "METADATA" }),
  notif: (sub: string, refId: string) => ({ PK: `NOTIF#${sub}`, SK: `OTP#${refId}` }),
};