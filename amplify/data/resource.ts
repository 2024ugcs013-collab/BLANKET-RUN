import { type ClientSchema, a, defineData } from "@aws-amplify/backend";
import { upsertProfile } from "../functions/upsert-profile/resource";
import { createPickupRequest } from "../functions/create-pickup-request/resource";
import { reschedulePickupRequest } from "../functions/reschedule-pickup-request/resource";
import { createShelterRequest } from "../functions/create-shelter-request/resource";
import { acceptPickupRequest } from "../functions/accept-pickup-request/resource";
import { releasePickup } from "../functions/release-pickup/resource";
import { cancelPickupRequest } from "../functions/cancel-pickup-request/resource";
import { sendOtp } from "../functions/send-otp/resource";
import { verifyPickupOtp } from "../functions/verify-pickup-otp/resource";
import { confirmDropOff } from "../functions/confirm-drop-off/resource";
import { acceptDeliveryRequest } from "../functions/accept-delivery-request/resource";
import { markPickedUp } from "../functions/mark-picked-up/resource";
import { verifyDeliveryOtp } from "../functions/verify-delivery-otp/resource";
import { cancelClaim } from "../functions/cancel-claim/resource";
import { updateShelterRequest } from "../functions/update-shelter-request/resource";
import { listNearby } from "../functions/list-nearby/resource";
import { getAdminLogsRange } from "../functions/get-admin-logs-range/resource";
import { adjustStock } from "../functions/adjust-stock/resource";
import { publishEvent } from "../functions/publish-event/resource";
import { adminRegisterUser } from "../functions/admin-register-user/resource";
import { listManagedUsers } from "../functions/list-managed-users/resource";

const schema = a.schema({
  RealtimeEvent: a.customType({
    channel: a.string().required(),
    payload: a.json().required(),
  }),

  // --- Read-Only DynamoDB Queries (BlanketRunDS) ---
  getCollectionPointStock: a
    .query()
    .arguments({ collectionPointId: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/getCollectionPointStock.js" })),

  getDonorDashboard: a
    .query()
    .arguments({ donorId: a.string() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Donor")])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/getDonorDashboard.js" })),

  getVolunteerProfile: a
    .query()
    .arguments({ volunteerId: a.string() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Volunteer")])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/getVolunteerProfile.js" })),

  getShelterProfile: a
    .query()
    .arguments({ shelterId: a.string() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Shelter")])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/getShelterProfile.js" })),

  getClaimById: a
    .query()
    .arguments({ claimId: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.groups(["Volunteer", "Shelter", "Admin"])])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/getClaimById.js" })),

  listVolunteerTasks: a
    .query()
    .arguments({ volunteerId: a.string(), prefix: a.string() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Volunteer")])
    .handler([
      a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/stashVolunteerProfile.js" }),
      a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/listVolunteerTasks.js" }),
    ]),

  listShelterItems: a
    .query()
    .arguments({ shelterId: a.string(), prefix: a.string() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Shelter")])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/listShelterItems.js" })),

  getRequestWithClaims: a
    .query()
    .arguments({ shelterId: a.string(), requestId: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/getRequestWithClaims.js" })),

  getPickupById: a
    .query()
    .arguments({ donorId: a.string(), pickupId: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/getPickupById.js" })),

  getAdminQueue: a
    .query()
    .arguments({ collectionPointId: a.string().required(), prefix: a.string() }) // "CLAIM#" | "PICKUP#"
    .returns(a.json())
    .authorization((allow) => [allow.group("Admin")])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/getAdminQueue.js" })),

  getAdminLogsByDay: a
    .query()
    .arguments({ date: a.string().required() }) // YYYY-MM-DD (IST)
    .returns(a.json())
    .authorization((allow) => [allow.group("Admin")])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/getAdminLogsByDay.js" })),

  getMyDemoOtp: a
    .query()
    .arguments({ purpose: a.string(), refId: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.groups(["Donor", "Shelter"])])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/getMyDemoOtp.js" })),

  // --- Lambda Queries ---
  listNearby: a
    .query()
    .arguments({ lat: a.float().required(), lng: a.float().required(), prefix: a.string().required(), radiusKm: a.float() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(listNearby)),

  getAdminLogsRange: a
    .query()
    .arguments({ startDate: a.string().required(), endDate: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Admin")])
    .handler(a.handler.function(getAdminLogsRange)),

  listManagedUsers: a
    .query()
    .arguments({ role: a.string() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Admin")])
    .handler(a.handler.function(listManagedUsers)),

  // --- Lambda Mutations ---
  upsertProfile: a
    .mutation()
    .arguments({
      role: a.string().required(),
      name: a.string().required(),
      phone: a.string(),
      email: a.string(),
      address: a.string(),
      lat: a.float(),
      lng: a.float(),
      vehicleCapacityUnits: a.integer(),
      collectionPointId: a.string(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(upsertProfile)),

  adminRegisterUser: a
    .mutation()
    .arguments({
      role: a.string().required(),
      email: a.string().required(),
      password: a.string().required(),
      name: a.string().required(),
      phone: a.string(),
      address: a.string(),
      lat: a.float(),
      lng: a.float(),
      vehicleCapacityUnits: a.integer(),
      requirePasswordChange: a.boolean(),
      sendInviteEmail: a.boolean(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.group("Admin")])
    .handler(a.handler.function(adminRegisterUser)),

  createPickupRequest: a
    .mutation()
    .arguments({
      items: a.json().required(),
      pickupAddress: a.string().required(),
      availabilitySlot: a.string(),
      slotStartAt: a.string(),
      slotEndAt: a.string(),
      lat: a.float().required(),
      lng: a.float().required(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.group("Donor")])
    .handler(a.handler.function(createPickupRequest)),

  reschedulePickupRequest: a
    .mutation()
    .arguments({
      pickupId: a.string().required(),
      availabilitySlot: a.string().required(),
      slotStartAt: a.string().required(),
      slotEndAt: a.string().required(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.group("Donor")])
    .handler(a.handler.function(reschedulePickupRequest)),

  createShelterRequest: a
    .mutation()
    .arguments({
      shelterName: a.string().required(),
      urgency: a.string().required(),
      requestedItems: a.json().required(),
      lat: a.float().required(),
      lng: a.float().required(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.group("Shelter")])
    .handler(a.handler.function(createShelterRequest)),

  acceptPickupRequest: a
    .mutation()
    .arguments({ donorId: a.string().required(), pickupId: a.string().required(), idempotencyKey: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Volunteer")])
    .handler(a.handler.function(acceptPickupRequest)),

  releasePickup: a
    .mutation()
    .arguments({ donorId: a.string().required(), pickupId: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Volunteer")])
    .handler(a.handler.function(releasePickup)),

  cancelPickupRequest: a
    .mutation()
    .arguments({ pickupId: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Donor")])
    .handler(a.handler.function(cancelPickupRequest)),

  sendOtp: a
    .mutation()
    .arguments({ purpose: a.string().required(), refId: a.string().required(), donorId: a.string(), items: a.json() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Volunteer")])
    .handler(a.handler.function(sendOtp)),

  verifyPickupOtp: a
    .mutation()
    .arguments({
      donorId: a.string().required(),
      pickupId: a.string().required(),
      otp: a.string().required(),
      idempotencyKey: a.string().required(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.group("Volunteer")])
    .handler(a.handler.function(verifyPickupOtp)),

  confirmDropOff: a
    .mutation()
    .arguments({ donorId: a.string().required(), pickupId: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Admin")])
    .handler(a.handler.function(confirmDropOff)),

  acceptDeliveryRequest: a
    .mutation()
    .arguments({
      shelterId: a.string().required(),
      requestId: a.string().required(),
      collectionPointId: a.string().required(),
      items: a.json().required(),
      idempotencyKey: a.string().required(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.group("Volunteer")])
    .handler(a.handler.function(acceptDeliveryRequest)),

  markPickedUp: a
    .mutation()
    .arguments({ claimId: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.groups(["Volunteer", "Admin"])])
    .handler(a.handler.function(markPickedUp)),

  verifyDeliveryOtp: a
    .mutation()
    .arguments({ claimId: a.string().required(), otp: a.string().required(), idempotencyKey: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Volunteer")])
    .handler(a.handler.function(verifyDeliveryOtp)),

  cancelClaim: a
    .mutation()
    .arguments({ claimId: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Volunteer")])
    .handler(a.handler.function(cancelClaim)),

  updateShelterRequest: a
    .mutation()
    .arguments({
      requestId: a.string().required(),
      requestedItems: a.json(),
      cancel: a.boolean(),
      idempotencyKey: a.string(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.group("Shelter")])
    .handler(a.handler.function(updateShelterRequest)),

  adjustStock: a
    .mutation()
    .arguments({ collectionPointId: a.string().required(), itemType: a.string().required(), delta: a.integer().required() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Admin")])
    .handler(a.handler.function(adjustStock)),

  updateVolunteerLocation: a
    .mutation()
    .arguments({ live_lat: a.float().required(), live_long: a.float().required() })
    .returns(a.json())
    .authorization((allow) => [allow.group("Volunteer")])
    .handler(a.handler.custom({ dataSource: "BlanketRunDS", entry: "./resolvers/updateVolunteerLocation.js" })),

  publishEvent: a
    .mutation()
    .arguments({ channel: a.string().required(), payload: a.json().required() })
    .returns(a.ref("RealtimeEvent"))
    .authorization((allow) => [allow.authenticated("identityPool")])
    .handler(a.handler.function(publishEvent)),

  onEvent: a
    .subscription()
    .for(a.ref("publishEvent"))
    .arguments({ channel: a.string().required() })
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.custom({ entry: "./resolvers/publishEvent.js" })),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
  },
});