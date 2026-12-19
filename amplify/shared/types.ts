export const ITEM_TYPES = ["BLANKET", "JACKET", "SWEATER", "SOCKS"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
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
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
  resendCount: number;
}

export interface AppSyncEvent<T = Record<string, any>> {
  arguments: T;
  identity: {
    sub: string;
    username?: string;
    groups?: string[];
    claims?: Record<string, any>;
  };
}