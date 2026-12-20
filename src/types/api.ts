export type ItemType = "BLANKET" | "JACKET" | "SWEATER" | "SOCKS";

export type Urgency = "1_CRITICAL" | "2_HIGH" | "3_NORMAL";

export type UserRole = "Donor" | "Volunteer" | "Admin" | "Shelter";

export type PickupStatus =
  | "OPEN"
  | "ACCEPTED"
  | "AWAITING_OTP"
  | "CONFIRMED"
  | "DROPPED_OFF"
  | "CANCELLED";

export type ShelterRequestStatus =
  | "OPEN"
  | "PARTIALLY_CLAIMED"
  | "FULLY_CLAIMED"
  | "REDUCED_OVERCLAIMED"
  | "FULFILLED"
  | "CANCELLED";

export type ClaimStatus = "CLAIMED" | "PICKED_UP" | "DELIVERED" | "CANCELLED";

export type CancelReason = "VOLUNTEER_CANCEL" | "TIMEOUT" | "SHELTER_REDUCED";

export type OtpPurpose = "PICKUP" | "DELIVERY";

export type NearbyPrefix = "CP#" | "REQ#" | "PICKUP#";

export type KnownDomainErrorCode =
  | "ALREADY_ACCEPTED"
  | "PICKUP_NOT_ACTIVATED"
  | "PICKUP_TIMED_OUT"
  | "TOO_MANY_ACTIVE_PICKUPS"
  | "REQUEST_NOT_OPEN"
  | "NOTHING_TO_CLAIM"
  | "EXCEEDS_REMAINING"
  | "INSUFFICIENT_STOCK"
  | "OTP_RESEND_LIMIT"
  | "OTP_EXPIRED_USED_OR_LOCKED"
  | "OTP_MISMATCH"
  | "OTP_ALREADY_USED"
  | "INVALID_STATE"
  | "REQUEST_CHANGED"
  | "REQUEST_CLOSED"
  | "CANNOT_INCREASE_AFTER_PICKUP"
  | "CLAIM_STATE_CHANGED"
  | "RESERVATION_MISSING"
  | "INCONSISTENT_REQUEST"
  | "CANNOT_INCREASE_AFTER_PICKUP"
  | "NOT_EXPIRED"
  | "FORBIDDEN"
  | "CONFLICT"
  | "ADMIN_REGISTRATION_REQUIRED"
  | "INVALID_PROFILE_INPUT"
  | "USER_ALREADY_EXISTS"
  | "INVALID_PASSWORD";

export type DomainErrorCode = KnownDomainErrorCode | (string & {});

export interface AppDomainError {
  code: DomainErrorCode;
  message: string;
}

export interface CollectionPoint {
  collectionPointId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  geohash5: string;
  isActive: boolean;
  adminSub?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Stock {
  collectionPointId: string;
  itemType: ItemType;
  totalReceived: number;
  availableQuantity: number;
  reservedQuantity: number;
  dispatchedQuantity: number;
  updatedAt: string;
}

export interface Shelter {
  shelterId: string;
  name: string;
  address: string;
  contactPhone: string;
  contactEmail: string;
  lat: number;
  lng: number;
  geohash5: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RequestLine {
  requested: number;
  claimed: number;
  delivered: number;
  remaining: number;
}

export interface ShelterNeedMap {
  jackets: number;
  sweaters: number;
  blanket: number;
  "socks(pairs)": number;
}

export interface ShelterRequest {
  requestId: string;
  shelterId: string;
  shelterName: string;
  urgency: Urgency;
  lines: Record<string, RequestLine>;
  need?: ShelterNeedMap;
  remainingTotal: number;
  status: ShelterRequestStatus;
  lat: number;
  lng: number;
  geohash5?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Volunteer {
  volunteerId: string;
  name: string;
  phone: string;
  email?: string;
  activeClaims: number;
  activePickups: number;
  maxActivePickups: number;
  live_lat?: number | null;
  live_long?: number | null;
  locationUpdatedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Donor {
  donorId: string;
  name: string;
  phone: string;
  email?: string;
  address: string;
  lat: number;
  lng: number;
  geohash5?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PickupRequest {
  pickupId: string;
  donorId: string;
  status: PickupStatus;
  items: Record<string, number>;
  totalItems?: number;
  itemsHash?: string;
  pickupAddress: string;
  availabilitySlot?: string;
  slotStartAt?: string;
  slotEndAt?: string;
  isActivate?: boolean;
  activatedAt?: string;
  searchRadiusKm?: number;
  lastExpandedAt?: string;
  expansionCount?: number;
  isTimedOut?: boolean;
  timedOutAt?: string;
  timeoutMessage?: string;
  lat: number;
  lng: number;
  geohash5?: string;
  collectionPointId: string;
  volunteerId?: string | null;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string;
  acceptedAt?: string;
  droppedOffAt?: string;
}

export interface ClaimSnapshot {
  shelterName: string;
  collectionPointName: string;
  urgency: Urgency;
}

export interface Claim {
  claimId: string;
  volunteerId: string;
  collectionPointId: string;
  shelterId: string;
  requestId: string;
  items: Record<string, number>;
  totalUnits: number;
  snapshot: ClaimSnapshot;
  status: ClaimStatus;
  cancelReason?: CancelReason;
  claimExpiresAt: number;
  createdAt: string;
  updatedAt: string;
  pickedUpAt?: string;
  deliveredAt?: string;
}

export type AdminLogType = "PICKUP_VERIFIED" | "DELIVERY_VERIFIED";

export interface AdminLog {
  logType?: AdminLogType;
  status?: string;
  refId?: string;
  pickupId?: string;
  donorId?: string;
  pickupAddress?: string;
  availabilitySlot?: string;
  lat?: number;
  lng?: number;
  claimId?: string;
  requestId?: string;
  shelterId?: string;
  shelterName?: string;
  volunteerId: string;
  collectionPointId: string;
  collectionPointName?: string;
  urgency?: Urgency | string;
  items: Record<string, number>;
  totalUnits: number;
  otpVerified?: boolean;
  requestCreatedAt?: string;
  acceptedAt?: string;
  pickedUpAt?: string;
  verifiedAt?: string;
  deliveredAt: string;
}

export interface DemoOtpNotification {
  purpose: OtpPurpose;
  refId: string;
  otp: string;
  expiresAt: number;
}

export type NearbyCollectionPoint = CollectionPoint & {
  entityType: "CollectionPoint";
  distanceKm: number;
};

export type NearbyPickupRequest = PickupRequest & {
  entityType: "PickupRequest";
  distanceKm: number;
};

export type NearbyShelterRequest = ShelterRequest & {
  entityType: "ShelterRequest";
  distanceKm: number;
};

export type NearbyItem =
  | NearbyCollectionPoint
  | NearbyPickupRequest
  | NearbyShelterRequest;

export interface DonorDashboardData {
  donor: Donor | null;
  pickups: PickupRequest[];
}

export interface VolunteerTasksData {
  volunteer: Volunteer | null;
  pickups: PickupRequest[];
  claims: Claim[];
}

export interface RequestWithClaimsData {
  request: ShelterRequest;
  claims: Claim[];
}

export interface AdminQueueData {
  collectionPointId: string;
  pickups: PickupRequest[];
  claims: Claim[];
}

export type UserProfile = Donor | Volunteer | Shelter | CollectionPoint;

export interface AuthSessionUser {
  sub: string;
  email?: string;
  role: UserRole | null;
  groups: UserRole[];
  hasProfile: boolean;
}

// ============================================================================
// Query Input Types
// ============================================================================

export interface GetCollectionPointStockInput {
  collectionPointId: string;
}

export interface GetDonorDashboardInput {
  donorId?: string;
}

export interface GetVolunteerProfileInput {
  volunteerId?: string;
}

export interface GetShelterProfileInput {
  shelterId?: string;
}

export interface GetClaimByIdInput {
  claimId: string;
}

export interface ListVolunteerTasksInput {
  volunteerId?: string;
}

export interface ListShelterItemsInput {
  shelterId?: string;
}

export interface GetRequestWithClaimsInput {
  shelterId?: string;
  requestId: string;
}

export interface GetPickupByIdInput {
  donorId?: string;
  pickupId: string;
}

export interface GetAdminQueueInput {
  collectionPointId: string;
}

export interface GetAdminLogsByDayInput {
  date: string; // YYYY-MM-DD (IST/UTC day bucket)
}

export interface GetAdminLogsRangeInput {
  startDate: string;
  endDate: string;
}

export interface ListNearbyInput {
  lat: number;
  lng: number;
  prefix: NearbyPrefix;
  radiusKm?: number;
}

export interface GetMyDemoOtpInput {
  purpose?: OtpPurpose;
  refId: string;
}

// ============================================================================
// Mutation Input & Result Types
// ============================================================================

export interface UpsertProfileInput {
  role: UserRole;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  lat?: number;
  lng?: number;
  collectionPointId?: string;
}

export type ManagedUserRole = "Volunteer" | "Shelter";

export interface ManagedUserRecord {
  sub: string;
  email: string;
  role: ManagedUserRole;
  name: string;
  phone?: string;
  address?: string;
  lat?: number;
  lng?: number;
  userStatus: string;
  enabled: boolean;
  createdAt: string;
}

export interface ListManagedUsersInput {
  role?: ManagedUserRole;
}

export interface ListManagedUsersResult {
  users: ManagedUserRecord[];
}

export interface AdminRegisterUserInput {
  role: ManagedUserRole;
  email: string;
  password: string;
  name: string;
  phone?: string;
  address?: string;
  lat?: number;
  lng?: number;
  requirePasswordChange?: boolean;
  sendInviteEmail?: boolean;
}

export interface AdminRegisterUserResult {
  user: ManagedUserRecord;
  profile: Volunteer | Shelter;
}

export interface CreatePickupRequestInput {
  items: Record<string, number>;
  pickupAddress: string;
  availabilitySlot?: string;
  slotStartAt?: string;
  slotEndAt?: string;
  lat: number;
  lng: number;
}

export interface ReschedulePickupRequestInput {
  pickupId: string;
  availabilitySlot: string;
  slotStartAt: string;
  slotEndAt: string;
}

export interface CreateShelterRequestInput {
  shelterName: string;
  urgency: Urgency;
  requestedItems: Record<string, number>;
  lat: number;
  lng: number;
}

export interface AcceptPickupRequestInput {
  donorId: string;
  pickupId: string;
  idempotencyKey: string;
}

export interface ReleasePickupInput {
  donorId: string;
  pickupId: string;
}

export interface CancelPickupRequestInput {
  pickupId: string;
}

export interface SendOtpInput {
  purpose: OtpPurpose;
  refId: string;
  donorId?: string;
  items?: Record<string, number>;
}

export interface SendOtpResult {
  sent: boolean;
  purpose: OtpPurpose;
  refId: string;
  expiresAt: number;
}

export interface VerifyPickupOtpInput {
  donorId: string;
  pickupId: string;
  otp: string;
  idempotencyKey: string;
}

export interface VerifyPickupOtpResult {
  pickupId: string;
  status: string;
  deleted?: boolean;
  items?: Record<string, number>;
  adminLog?: AdminLog;
  replayed?: boolean;
}

export interface ConfirmDropOffInput {
  donorId: string;
  pickupId: string;
}

export interface AcceptDeliveryRequestInput {
  shelterId: string;
  requestId: string;
  collectionPointId: string;
  items: Record<string, number>;
  idempotencyKey: string;
}

export interface MarkPickedUpInput {
  claimId: string;
}

export interface VerifyDeliveryOtpInput {
  claimId: string;
  otp: string;
  idempotencyKey: string;
}

export interface VerifyDeliveryOtpResult {
  claimId: string;
  status: string;
  deleted?: boolean;
  items?: Record<string, number>;
  adminLog?: AdminLog;
  replayed?: boolean;
}

export interface CancelClaimInput {
  claimId: string;
  idempotencyKey?: string;
}

export interface UpdateShelterRequestInput {
  requestId: string;
  requestedItems?: Record<string, number>;
  cancel?: boolean;
  idempotencyKey?: string;
}

export interface AdjustStockInput {
  collectionPointId: string;
  itemType: ItemType;
  delta: number;
}

export interface UpdateVolunteerLocationInput {
  live_lat: number;
  live_long: number;
}

export interface MutationAck {
  id?: string;
  status: string;
  replayed?: boolean;
}

// ============================================================================
// Real-time Channel Types
// ============================================================================

export type RealtimeChannel =
  | `cp:${string}:stock`
  | `donor:${string}:pickups`
  | `pickup:${string}`
  | `shelter:${string}:requests`
  | `req:${string}`
  | `claim:${string}`
  | `geo:${string}:open`
  | `vol:${string}:tasks`
  | `admin:${string}:queue`;

export interface RealtimeEventPayload<T = unknown> {
  channel: RealtimeChannel;
  eventName: "INSERT" | "MODIFY" | "REMOVE";
  entityType: string;
  item: T;
  receivedAt: number;
}
