import { defineBackend } from "@aws-amplify/backend";
import * as ddb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import { RemovalPolicy } from "aws-cdk-lib";

import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { upsertProfile } from "./functions/upsert-profile/resource";
import { createPickupRequest } from "./functions/create-pickup-request/resource";
import { createShelterRequest } from "./functions/create-shelter-request/resource";
import { acceptPickupRequest } from "./functions/accept-pickup-request/resource";
import { releasePickup } from "./functions/release-pickup/resource";
import { cancelPickupRequest } from "./functions/cancel-pickup-request/resource";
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
import { adminRegisterUser } from "./functions/admin-register-user/resource";
import { listManagedUsers } from "./functions/list-managed-users/resource";

const backend = defineBackend({
  auth,
  data,
  upsertProfile,
  createPickupRequest,
  createShelterRequest,
  acceptPickupRequest,
  releasePickup,
  cancelPickupRequest,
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
  adminRegisterUser,
  listManagedUsers,
});

const stack = backend.createStack("BlanketRunStack");

const table = new ddb.Table(stack, "BlanketRunTable", {
  tableName: "BlanketRunTable",
  partitionKey: { name: "PK", type: ddb.AttributeType.STRING },
  sortKey: { name: "SK", type: ddb.AttributeType.STRING },
  billingMode: ddb.BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
  timeToLiveAttribute: "ttl",
  removalPolicy: RemovalPolicy.RETAIN,
});

table.addGlobalSecondaryIndex({
  indexName: "GSI1_Volunteer",
  partitionKey: { name: "GSI1PK", type: ddb.AttributeType.STRING },
  sortKey: { name: "GSI1SK", type: ddb.AttributeType.STRING },
  projectionType: ddb.ProjectionType.INCLUDE,
  nonKeyAttributes: [
    "entityType",
    "status",
    "items",
    "totalUnits",
    "claimId",
    "pickupId",
    "requestId",
    "shelterId",
    "shelterName",
    "collectionPointId",
    "donorId",
    "deliveredAt",
    "createdAt",
    "updatedAt",
    "claimExpiresAt",
  ],
});

table.addGlobalSecondaryIndex({
  indexName: "GSI2_Owner",
  partitionKey: { name: "GSI2PK", type: ddb.AttributeType.STRING },
  sortKey: { name: "GSI2SK", type: ddb.AttributeType.STRING },
  projectionType: ddb.ProjectionType.INCLUDE,
  nonKeyAttributes: [
    "entityType",
    "status",
    "urgency",
    "lines",
    "remainingTotal",
    "requestId",
    "claimId",
    "items",
    "totalUnits",
    "volunteerId",
    "collectionPointId",
    "shelterName",
    "deliveredAt",
    "createdAt",
    "updatedAt",
  ],
});

table.addGlobalSecondaryIndex({
  indexName: "GSI3_Ref",
  partitionKey: { name: "GSI3PK", type: ddb.AttributeType.STRING },
  sortKey: { name: "GSI3SK", type: ddb.AttributeType.STRING },
  projectionType: ddb.ProjectionType.INCLUDE,
  nonKeyAttributes: [
    "entityType",
    "status",
    "shelterId",
    "volunteerId",
    "donorId",
    "items",
    "lines",
    "remainingTotal",
    "totalUnits",
    "claimId",
    "requestId",
    "pickupId",
    "createdAt",
  ],
});

table.addGlobalSecondaryIndex({
  indexName: "GSI4_Geo",
  partitionKey: { name: "GSI4PK", type: ddb.AttributeType.STRING },
  sortKey: { name: "GSI4SK", type: ddb.AttributeType.STRING },
  projectionType: ddb.ProjectionType.INCLUDE,
  nonKeyAttributes: [
    "entityType",
    "status",
    "name",
    "lat",
    "lng",
    "urgency",
    "lines",
    "remainingTotal",
    "items",
    "shelterId",
    "shelterName",
    "requestId",
    "pickupId",
    "claimId",
    "collectionPointId",
    "donorId",
    "totalUnits",
    "createdAt",
  ],
});

const allFunctions = [
  backend.upsertProfile,
  backend.createPickupRequest,
  backend.createShelterRequest,
  backend.acceptPickupRequest,
  backend.releasePickup,
  backend.cancelPickupRequest,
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

const ds = backend.data.addDynamoDbDataSource("BlanketRunDS", table);
ds.grantPrincipal.addToPrincipalPolicy(
  new iam.PolicyStatement({
    effect: iam.Effect.DENY,
    actions: [
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:TransactWriteItems",
    ],
    resources: [table.tableArn, `${table.tableArn}/index/*`],
  })
);