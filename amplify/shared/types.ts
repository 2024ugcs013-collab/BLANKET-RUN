export type ItemType = "BLANKET" | "JACKET" | "SWEATER" | "SOCKS";
export type Urgency = "1_CRITICAL" | "2_HIGH" | "3_NORMAL";
export type Group = "Donor" | "Volunteer" | "Admin" | "Shelter";

export interface Line {
  requested: number;
  claimed: number;
  delivered: number;
  remaining: number;
}
export type Lines = Record<string, Line>;

export interface InlineOtp {
  code: string;
  hash: string;
  payloadHash: string;
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
  resendCount: number;
}

export interface AppSyncEvent<T = Record<string, any>> {
  arguments: T;
  identity: {
    sub: string;
    groups?: string[];
    claims?: Record<string, any>;
  };
}