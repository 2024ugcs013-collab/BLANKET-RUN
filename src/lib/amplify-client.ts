import { Amplify, type ResourcesConfig } from "aws-amplify";
import { generateClient } from "aws-amplify/data";
import type { Schema } from "../../amplify/data/resource";
import { USE_MOCKS } from "@/lib/constants";
import { DomainClientError, parseDomainError } from "@/lib/auth-helpers";
import { mockApi } from "@/lib/mock-data";
import type {
  AcceptDeliveryRequestInput,
  AcceptPickupRequestInput,
  AdjustStockInput,
  AdminLog,
  AdminQueueData,
  AdminRegisterUserInput,
  AdminRegisterUserResult,
  CancelClaimInput,
  CancelPickupRequestInput,
  Claim,
  ConfirmDropOffInput,
  CreatePickupRequestInput,
  CreateShelterRequestInput,
  DemoOtpNotification,
  DonorDashboardData,
  GetAdminLogsByDayInput,
  GetAdminLogsRangeInput,
  GetAdminQueueInput,
  GetClaimByIdInput,
  GetCollectionPointStockInput,
  GetDonorDashboardInput,
  GetMyDemoOtpInput,
  GetPickupByIdInput,
  GetRequestWithClaimsInput,
  GetShelterProfileInput,
  GetVolunteerProfileInput,
  ListManagedUsersInput,
  ListManagedUsersResult,
  ListNearbyInput,
  ListShelterItemsInput,
  ListVolunteerTasksInput,
  ManagedUserRecord,
  MarkPickedUpInput,
  NearbyItem,
  PickupRequest,
  ReleasePickupInput,
  RequestWithClaimsData,
  ReschedulePickupRequestInput,
  SendOtpInput,
  SendOtpResult,
  Shelter,
  ShelterRequest,
  Stock,
  UpdateShelterRequestInput,
  UpdateVolunteerLocationInput,
  UpsertProfileInput,
  VerifyDeliveryOtpInput,
  VerifyDeliveryOtpResult,
  VerifyPickupOtpInput,
  VerifyPickupOtpResult,
  Volunteer,
  VolunteerTasksData,
} from "@/types/api";

let configured = false;
let configuredSignature: string | null = null;

export function readClientAmplifyOutputs(): ResourcesConfig | null {
  const raw = process.env.NEXT_PUBLIC_AMPLIFY_OUTPUTS;
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.length <= 2) return null;
  try {
    const parsed = JSON.parse(trimmed) as ResourcesConfig;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && Object.keys(parsed).length > 0) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function configureAmplifyClient(overrideConfig?: ResourcesConfig | null): void {
  const config =
    overrideConfig && typeof overrideConfig === "object" && Object.keys(overrideConfig).length > 0
      ? overrideConfig
      : readClientAmplifyOutputs();

  if (config) {
    const signature = JSON.stringify(config);
    if (!configured || configuredSignature !== signature) {
      Amplify.configure(config, { ssr: true });
      configured = true;
      configuredSignature = signature;
      cachedClient = null;
    }
    return;
  }

  if (USE_MOCKS && !configured) {
    configured = true;
  }
}

type AnyAmplifyClient = ReturnType<typeof generateClient<Schema>> & {
  queries: Record<string, (args?: Record<string, unknown>) => Promise<{ data?: unknown; errors?: unknown[] }>>;
  mutations: Record<string, (args?: Record<string, unknown>) => Promise<{ data?: unknown; errors?: unknown[] }>>;
};

let cachedClient: AnyAmplifyClient | null = null;

export function getAmplifyDataClient(): AnyAmplifyClient {
  configureAmplifyClient();
  if (!cachedClient) {
    cachedClient = generateClient<Schema>() as unknown as AnyAmplifyClient;
  }
  return cachedClient;
}

const AWS_JSON_ARG_KEYS = new Set([
  "requestedItems",
  "items",
  "payload",
]);

function serializeAwsJsonArgs(
  args?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!args) return args;
  const serialized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    if (value === undefined) continue;
    if (AWS_JSON_ARG_KEYS.has(key) && value !== null && typeof value !== "string") {
      serialized[key] = JSON.stringify(value);
    } else {
      serialized[key] = value;
    }
  }
  return serialized;
}

function unwrapAwsJson<T>(value: unknown): T {
  let current = value;
  for (let i = 0; i < 2 && typeof current === "string"; i += 1) {
    const trimmed = current.trim();
    if (!trimmed) break;
    try {
      current = JSON.parse(current);
    } catch {
      break;
    }
  }
  return current as T;
}

async function callOperation<T>(
  kind: "queries" | "mutations",
  name: string,
  args?: Record<string, unknown>
): Promise<T> {
  try {
    const client = getAmplifyDataClient();
    const fn = client[kind]?.[name];
    if (typeof fn !== "function") {
      throw new DomainClientError(
        "CONFLICT",
        `Amplify operation "${name}" is not available yet. Enable NEXT_PUBLIC_USE_MOCKS=true or deploy amplify/data/resource.ts.`
      );
    }
    const response = await fn(serializeAwsJsonArgs(args));
    if (response.errors && response.errors.length > 0) {
      const parsed = parseDomainError({ errors: response.errors });
      throw new DomainClientError(parsed.code, parsed.message);
    }
    return unwrapAwsJson<T>(response.data);
  } catch (err) {
    const parsed = parseDomainError(err);
    throw new DomainClientError(parsed.code, parsed.message);
  }
}

export const apiClient = {
  // Queries
  getCollectionPointStock(input: GetCollectionPointStockInput): Promise<Stock[]> {
    if (USE_MOCKS) return mockApi.getCollectionPointStock(input);
    return callOperation<Stock[]>("queries", "getCollectionPointStock", { ...input });
  },

  getDonorDashboard(input?: GetDonorDashboardInput): Promise<DonorDashboardData> {
    if (USE_MOCKS) return mockApi.getDonorDashboard(input);
    return callOperation<DonorDashboardData>("queries", "getDonorDashboard", { ...input });
  },

  getVolunteerProfile(input?: GetVolunteerProfileInput): Promise<Volunteer | null> {
    if (USE_MOCKS) return mockApi.getVolunteerProfile(input);
    return callOperation<Volunteer | null>("queries", "getVolunteerProfile", { ...input });
  },

  getShelterProfile(input?: GetShelterProfileInput): Promise<Shelter | null> {
    if (USE_MOCKS) return mockApi.getShelterProfile(input);
    return callOperation<Shelter | null>("queries", "getShelterProfile", { ...input });
  },

  getClaimById(input: GetClaimByIdInput): Promise<Claim | null> {
    if (USE_MOCKS) return mockApi.getClaimById(input);
    return callOperation<Claim | null>("queries", "getClaimById", { ...input });
  },

  listVolunteerTasks(input?: ListVolunteerTasksInput): Promise<VolunteerTasksData> {
    if (USE_MOCKS) return mockApi.listVolunteerTasks(input);
    return callOperation<VolunteerTasksData>("queries", "listVolunteerTasks", { ...input });
  },

  listShelterItems(
    input?: ListShelterItemsInput
  ): Promise<{ requests: ShelterRequest[]; claims: Claim[] }> {
    if (USE_MOCKS) return mockApi.listShelterItems(input);
    return callOperation<{ requests: ShelterRequest[]; claims: Claim[] }>(
      "queries",
      "listShelterItems",
      { ...input }
    );
  },

  getRequestWithClaims(input: GetRequestWithClaimsInput): Promise<RequestWithClaimsData> {
    if (USE_MOCKS) return mockApi.getRequestWithClaims(input);
    return callOperation<RequestWithClaimsData>("queries", "getRequestWithClaims", {
      ...input,
    });
  },

  getPickupById(input: GetPickupByIdInput): Promise<PickupRequest | null> {
    if (USE_MOCKS) return mockApi.getPickupById(input);
    return callOperation<PickupRequest | null>("queries", "getPickupById", { ...input });
  },

  getAdminQueue(input: GetAdminQueueInput): Promise<AdminQueueData> {
    if (USE_MOCKS) return mockApi.getAdminQueue(input);
    return callOperation<AdminQueueData>("queries", "getAdminQueue", { ...input });
  },

  getAdminLogsByDay(input: GetAdminLogsByDayInput): Promise<AdminLog[]> {
    if (USE_MOCKS) return mockApi.getAdminLogsByDay(input);
    return callOperation<AdminLog[]>("queries", "getAdminLogsByDay", { ...input });
  },

  getAdminLogsRange(input: GetAdminLogsRangeInput): Promise<AdminLog[]> {
    if (USE_MOCKS) return mockApi.getAdminLogsRange(input);
    return callOperation<AdminLog[]>("queries", "getAdminLogsRange", { ...input });
  },

  listNearby(input: ListNearbyInput): Promise<NearbyItem[]> {
    if (USE_MOCKS) return mockApi.listNearby(input);
    return callOperation<NearbyItem[]>("queries", "listNearby", { ...input });
  },

  getMyDemoOtp(input: GetMyDemoOtpInput): Promise<DemoOtpNotification | null> {
    if (USE_MOCKS) return mockApi.getMyDemoOtp(input);
    return callOperation<DemoOtpNotification | null>("queries", "getMyDemoOtp", {
      ...input,
    });
  },

  async listManagedUsers(input?: ListManagedUsersInput): Promise<ManagedUserRecord[]> {
    if (USE_MOCKS) return mockApi.listManagedUsers(input);
    const parsed = await callOperation<
      ListManagedUsersResult | ManagedUserRecord[] | null
    >("queries", "listManagedUsers", {
      ...(input ?? {}),
    });
    if (Array.isArray(parsed)) return parsed;
    return parsed?.users ?? [];
  },

  // Mutations
  upsertProfile(input: UpsertProfileInput) {
    if (USE_MOCKS) return mockApi.upsertProfile(input);
    return callOperation("mutations", "upsertProfile", { ...input });
  },

  adminRegisterUser(input: AdminRegisterUserInput): Promise<AdminRegisterUserResult> {
    if (USE_MOCKS) return mockApi.adminRegisterUser(input);
    return callOperation<AdminRegisterUserResult>("mutations", "adminRegisterUser", {
      ...input,
    });
  },

  createPickupRequest(input: CreatePickupRequestInput): Promise<PickupRequest> {
    if (USE_MOCKS) return mockApi.createPickupRequest(input);
    return callOperation<PickupRequest>("mutations", "createPickupRequest", { ...input });
  },

  reschedulePickupRequest(
    input: ReschedulePickupRequestInput
  ): Promise<PickupRequest> {
    if (USE_MOCKS) return mockApi.reschedulePickupRequest(input);
    return callOperation<PickupRequest>("mutations", "reschedulePickupRequest", { ...input });
  },

  createShelterRequest(input: CreateShelterRequestInput): Promise<ShelterRequest> {
    if (USE_MOCKS) return mockApi.createShelterRequest(input);
    return callOperation<ShelterRequest>("mutations", "createShelterRequest", { ...input });
  },

  acceptPickupRequest(input: AcceptPickupRequestInput): Promise<PickupRequest> {
    if (USE_MOCKS) return mockApi.acceptPickupRequest(input);
    return callOperation<PickupRequest>("mutations", "acceptPickupRequest", { ...input });
  },

  releasePickup(input: ReleasePickupInput) {
    if (USE_MOCKS) return mockApi.releasePickup(input);
    return callOperation("mutations", "releasePickup", { ...input });
  },

  cancelPickupRequest(input: CancelPickupRequestInput) {
    if (USE_MOCKS) return mockApi.cancelPickupRequest(input);
    return callOperation("mutations", "cancelPickupRequest", { ...input });
  },

  sendOtp(input: SendOtpInput): Promise<SendOtpResult> {
    if (USE_MOCKS) return mockApi.sendOtp(input);
    return callOperation<SendOtpResult>("mutations", "sendOtp", { ...input });
  },

  verifyPickupOtp(input: VerifyPickupOtpInput): Promise<VerifyPickupOtpResult> {
    if (USE_MOCKS) return mockApi.verifyPickupOtp(input);
    return callOperation<VerifyPickupOtpResult>("mutations", "verifyPickupOtp", { ...input });
  },

  confirmDropOff(input: ConfirmDropOffInput) {
    if (USE_MOCKS) return mockApi.confirmDropOff(input);
    return callOperation("mutations", "confirmDropOff", { ...input });
  },

  acceptDeliveryRequest(input: AcceptDeliveryRequestInput): Promise<Claim> {
    if (USE_MOCKS) return mockApi.acceptDeliveryRequest(input);
    return callOperation<Claim>("mutations", "acceptDeliveryRequest", { ...input });
  },

  markPickedUp(input: MarkPickedUpInput) {
    if (USE_MOCKS) return mockApi.markPickedUp(input);
    return callOperation("mutations", "markPickedUp", { ...input });
  },

  verifyDeliveryOtp(input: VerifyDeliveryOtpInput): Promise<VerifyDeliveryOtpResult> {
    if (USE_MOCKS) return mockApi.verifyDeliveryOtp(input);
    return callOperation<VerifyDeliveryOtpResult>("mutations", "verifyDeliveryOtp", { ...input });
  },

  cancelClaim(input: CancelClaimInput) {
    if (USE_MOCKS) return mockApi.cancelClaim(input);
    return callOperation("mutations", "cancelClaim", { ...input });
  },

  updateShelterRequest(input: UpdateShelterRequestInput) {
    if (USE_MOCKS) return mockApi.updateShelterRequest(input);
    return callOperation("mutations", "updateShelterRequest", { ...input });
  },

  adjustStock(input: AdjustStockInput): Promise<Stock> {
    if (USE_MOCKS) return mockApi.adjustStock(input);
    return callOperation<Stock>("mutations", "adjustStock", { ...input });
  },

  updateVolunteerLocation(input: UpdateVolunteerLocationInput): Promise<Volunteer> {
    if (USE_MOCKS) return mockApi.updateVolunteerLocation(input);
    return callOperation<Volunteer>("mutations", "updateVolunteerLocation", { ...input });
  },
};
