import { defineBackend } from "@aws-amplify/backend";
import * as ddb from "aws-cdk-lib/aws-dynamodb";
import { RemovalPolicy } from "aws-cdk-lib";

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

for (const fn of allFunctions) {
  fn.addEnvironment("TABLE_NAME", table.tableName);
  table.grantReadWriteData(fn.resources.lambda);
}