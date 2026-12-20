import { defineBackend } from "@aws-amplify/backend";
import * as ddb from "aws-cdk-lib/aws-dynamodb";
import { RemovalPolicy, Stack } from "aws-cdk-lib";
import { CfnFunctionConfiguration } from "aws-cdk-lib/aws-appsync";

import { DynamoEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { StartingPosition } from "aws-cdk-lib/aws-lambda";
import * as iam from "aws-cdk-lib/aws-iam";

import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { upsertProfile } from "./functions/upsert-profile/resource";
import { createPickupRequest } from "./functions/create-pickup-request/resource";
import { createShelterRequest } from "./functions/create-shelter-request/resource";
import { acceptPickupRequest } from "./functions/accept-pickup-request/resource";
import { releasePickup } from "./functions/release-pickup/resource";
import { cancelPickupRequest } from "./functions/cancel-pickup-request/resource";
import { sendOtp } from "./functions/send-otp/resource";
import { verifyPickupOtp } from "./functions/verify-pickup-otp/resource";
import { confirmDropOff } from "./functions/confirm-drop-off/resource";
import { acceptDeliveryRequest } from "./functions/accept-delivery-request/resource";
import { markPickedUp } from "./functions/mark-picked-up/resource";
import { verifyDeliveryOtp } from "./functions/verify-delivery-otp/resource";
import { cancelClaim } from "./functions/cancel-claim/resource";
import { releaseReservation } from "./functions/release-reservation/resource";
import { updateShelterRequest } from "./functions/update-shelter-request/resource";
import { listNearby } from "./functions/list-nearby/resource";
import { getAdminLogsRange } from "./functions/get-admin-logs-range/resource";
import { adjustStock } from "./functions/adjust-stock/resource";
import { streamPublisher } from "./functions/stream-publisher/resource";
import { publishEvent } from "./functions/publish-event/resource";
import { adminRegisterUser } from "./functions/admin-register-user/resource";
import { listManagedUsers } from "./functions/list-managed-users/resource";
import { escalatePendingPickups } from "./functions/escalate-pending-pickups/resource";
import { expandPickupRadius } from "./functions/expand-pickup-radius/resource";
import { reschedulePickupRequest } from "./functions/reschedule-pickup-request/resource";

const backend = defineBackend({
  auth,
  data,
  upsertProfile,
  createPickupRequest,
  createShelterRequest,
  acceptPickupRequest,
  releasePickup,
  cancelPickupRequest,
  sendOtp,
  verifyPickupOtp,
  confirmDropOff,
  acceptDeliveryRequest,
  markPickedUp,
  verifyDeliveryOtp,
  cancelClaim,
  releaseReservation,
  updateShelterRequest,
  listNearby,
  getAdminLogsRange,
  adjustStock,
  streamPublisher,
  publishEvent,
  adminRegisterUser,
  listManagedUsers,
  escalatePendingPickups,
  expandPickupRadius,
  reschedulePickupRequest,
});

const stack = backend.createStack("BlanketRunStack");

const table = new ddb.Table(stack, "BlanketRunTable", {
  tableName: "BlanketRunTable",
  partitionKey: { name: "PK", type: ddb.AttributeType.STRING },
  sortKey: { name: "SK", type: ddb.AttributeType.STRING },
  billingMode: ddb.BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: "ttl",
  stream: ddb.StreamViewType.NEW_AND_OLD_IMAGES,
  removalPolicy: RemovalPolicy.RETAIN,
});

const tableGsis = [
  { indexName: "GSI1_Volunteer", pk: "GSI1PK", sk: "GSI1SK" },
  { indexName: "GSI2_Owner", pk: "GSI2PK", sk: "GSI2SK" },
  { indexName: "GSI3_Ref", pk: "GSI3PK", sk: "GSI3SK" },
  { indexName: "GSI4_Geo", pk: "GSI4PK", sk: "GSI4SK" },
] as const;

for (const gsi of tableGsis) {
  table.addGlobalSecondaryIndex({
    indexName: gsi.indexName,
    partitionKey: { name: gsi.pk, type: ddb.AttributeType.STRING },
    sortKey: { name: gsi.sk, type: ddb.AttributeType.STRING },
    projectionType: ddb.ProjectionType.ALL,
  });
}

const blanketRunDs = backend.data.addDynamoDbDataSource("BlanketRunDS", table);
// Ensure JS AppSync functions referencing "BlanketRunDS" wait for the CfnDataSource.
for (const child of Stack.of(backend.data).node.findAll()) {
  if (child instanceof CfnFunctionConfiguration && child.dataSourceName === "BlanketRunDS") {
    child.addResourceDependency(blanketRunDs.ds);
  }
}

const allFunctions = [
  backend.upsertProfile,
  backend.createPickupRequest,
  backend.createShelterRequest,
  backend.acceptPickupRequest,
  backend.releasePickup,
  backend.cancelPickupRequest,
  backend.sendOtp,
  backend.verifyPickupOtp,
  backend.confirmDropOff,
  backend.acceptDeliveryRequest,
  backend.markPickedUp,
  backend.verifyDeliveryOtp,
  backend.cancelClaim,
  backend.releaseReservation,
  backend.updateShelterRequest,
  backend.listNearby,
  backend.getAdminLogsRange,
  backend.adjustStock,
  backend.streamPublisher,
  backend.adminRegisterUser,
  backend.listManagedUsers,
  backend.escalatePendingPickups,
  backend.expandPickupRadius,
  backend.reschedulePickupRequest,
];

backend.sendOtp.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    actions: ["sns:Publish"],
    resources: ["*"],
  })
);

backend.streamPublisher.resources.lambda.addEventSource(
  new DynamoEventSource(table, {
    startingPosition: StartingPosition.LATEST,
    batchSize: 50,
    retryAttempts: 3,
  })
);

backend.streamPublisher.addEnvironment("APPSYNC_ENDPOINT", backend.data.graphqlUrl);
backend.streamPublisher.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    actions: ["appsync:GraphQL"],
    resources: [`${backend.data.resources.graphqlApi.arn}/*`],
  })
);

backend.upsertProfile.addEnvironment(
  "USER_POOL_ID",
  backend.auth.resources.userPool.userPoolId
);
backend.upsertProfile.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    actions: [
      "cognito-idp:AdminListGroupsForUser",
      "cognito-idp:AdminAddUserToGroup",
    ],
    resources: [backend.auth.resources.userPool.userPoolArn],
  })
);

backend.adminRegisterUser.addEnvironment(
  "USER_POOL_ID",
  backend.auth.resources.userPool.userPoolId
);
backend.adminRegisterUser.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    actions: [
      "cognito-idp:AdminCreateUser",
      "cognito-idp:AdminSetUserPassword",
      "cognito-idp:AdminAddUserToGroup",
      "cognito-idp:AdminDeleteUser",
    ],
    resources: [backend.auth.resources.userPool.userPoolArn],
  })
);

backend.listManagedUsers.addEnvironment(
  "USER_POOL_ID",
  backend.auth.resources.userPool.userPoolId
);
backend.listManagedUsers.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    actions: ["cognito-idp:ListUsersInGroup"],
    resources: [backend.auth.resources.userPool.userPoolArn],
  })
);

for (const fn of allFunctions) {
  fn.addEnvironment("TABLE_NAME", table.tableName);
  table.grantReadWriteData(fn.resources.lambda);
}

// EventBridge Scheduler for automatic 2-hour reservation timeout release
const schedulerStack = Stack.of(backend.releaseReservation.resources.lambda);
const claimSchedulerRole = new iam.Role(schedulerStack, "ClaimSchedulerRole", {
  assumedBy: new iam.ServicePrincipal("scheduler.amazonaws.com"),
});
backend.releaseReservation.resources.lambda.grantInvoke(claimSchedulerRole);

backend.acceptDeliveryRequest.addEnvironment(
  "RELEASE_RESERVATION_ARN",
  backend.releaseReservation.resources.lambda.functionArn
);
backend.acceptDeliveryRequest.addEnvironment(
  "SCHEDULER_ROLE_ARN",
  claimSchedulerRole.roleArn
);
backend.acceptDeliveryRequest.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    actions: ["scheduler:CreateSchedule", "scheduler:DeleteSchedule"],
    resources: ["arn:aws:scheduler:*:*:schedule/default/claim-timeout-*"],
  })
);
backend.acceptDeliveryRequest.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    actions: ["iam:PassRole"],
    resources: [claimSchedulerRole.roleArn],
  })
);

for (const fn of [backend.markPickedUp, backend.cancelClaim, backend.updateShelterRequest]) {
  fn.resources.lambda.addToRolePolicy(
    new iam.PolicyStatement({
      actions: ["scheduler:DeleteSchedule"],
      resources: ["arn:aws:scheduler:*:*:schedule/default/claim-timeout-*"],
    })
  );
}

// EventBridge Scheduler for progressive 5-minute pickup radius expansion once activated
const expandSchedulerStack = Stack.of(backend.expandPickupRadius.resources.lambda);
const expandSchedulerRole = new iam.Role(expandSchedulerStack, "PickupExpandSchedulerRole", {
  assumedBy: new iam.ServicePrincipal("scheduler.amazonaws.com"),
});
backend.expandPickupRadius.resources.lambda.grantInvoke(expandSchedulerRole);

backend.streamPublisher.addEnvironment(
  "EXPAND_RADIUS_ARN",
  backend.expandPickupRadius.resources.lambda.functionArn
);
backend.streamPublisher.addEnvironment(
  "EXPAND_SCHEDULER_ROLE_ARN",
  expandSchedulerRole.roleArn
);
backend.streamPublisher.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    actions: ["scheduler:CreateSchedule", "scheduler:DeleteSchedule"],
    resources: ["arn:aws:scheduler:*:*:schedule/default/pickup-expand-*"],
  })
);
backend.streamPublisher.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    actions: ["iam:PassRole"],
    resources: [expandSchedulerRole.roleArn],
  })
);
backend.expandPickupRadius.resources.lambda.addToRolePolicy(
  new iam.PolicyStatement({
    actions: ["scheduler:DeleteSchedule"],
    resources: ["arn:aws:scheduler:*:*:schedule/default/pickup-expand-*"],
  })
);