# ShelterSync

**Real-time winter relief logistics: every blanket tracked from the donor's doorstep to the night shelter.**

🔗 **Live app:** https://main.dmev60fnl6u8u.amplifyapp.com/

🔗 **Demo Video:** https://youtu.be/qtURMBddec0?si=P5AWOeuJCEp4b8Xs

---

## The problem

Every winter people donate warm clothes, and night shelters still run short. Collecting is the easy part. Coordinating is hard: stock sits idle at one hub while a shelter waits, or two volunteers get promised the same items. ShelterSync gives donors, volunteers, shelters and hub admins a live view of what is available and what is needed.

## Roles

| Role | What they do | How they get an account |
|---|---|---|
| **Donor** | Lists items, gives a pickup address and picks a two-hour slot | Signs up and verifies their email through OTP|
| **Volunteer** | Finds nearby pickups and requests, collects and delivers | Registered by an Admin |
| **Night Shelter** | Requests items, changes needs, confirms deliveries by OTP | Registered by an Admin |
| **Hub Admin** | Manages hubs, stock, users and delivery logs | Added to the Cognito `Admin` group |

## How it works

### Donor to hub

1. The donor schedules a pickup with items, address and a two-hour slot.
2. A volunteer accepts it from the map of open pickups.
3. At the door, the volunteer confirms the item counts and requests an OTP.
4. The OTP appears on the donor's screen. The donor shares it with the volunteer.
5. Once the volunteer enters it, the items are added to the hub's stock and the handover is logged.

### Hub to shelter

1. The shelter posts a request and marks its urgency.
2. A volunteer accepts it. The stock is reserved immediately, so nobody else can claim it.
3. The volunteer collects the items from the hub and marks them picked up.
4. At the shelter, the OTP appears on the shelter's screen.
5. Once the volunteer enters it, the stock is marked dispatched and an Admin Log entry is written.

### OTPs

Handover OTPs are **shown inside the app**, to the donor at pickup and to the shelter when a volunteer has accepted the request. No SMS or email is used for them.

Email is used only for accounts, through Amazon Cognito: donors receive a verification code at sign-up, and an Admin can choose to send an invitation email when registering a volunteer or shelter.

### Mid-route changes

| When the shelter edits its request | Increase | Decrease |
|---|---|---|
| Before the volunteer leaves the hub | ✅ | ✅ |
| After the volunteer has picked up the items | ❌ | ✅ |

A decrease releases the excess quantity back into the hub's available stock.

## Keeping inventory accurate

- **No double claims.** Claims run as DynamoDB transactions (`TransactWriteItems`) with status and version checks.
- **No negative stock.** A reservation succeeds only if enough stock is available.
- **Safe retries.** Idempotency keys (valid for 24 hours) stop a retried action from being applied twice.
- **No stuck reservations.** A claim not picked up within 2 hours is released by EventBridge Scheduler.

## Finding nearby pickups

A pickup becomes visible two hours before its slot, within **5 km**. While unclaimed, the radius widens every 5 minutes: 10, 15, 25 and then 35 km. Donors can reschedule pickups that time out.

## Architecture

<img src="architecture.png">

**Stack:** Next.js, TypeScript, Tailwind CSS, Leaflet, AWS Amplify Gen 2.

The data lives in one DynamoDB table with four global secondary indexes: volunteer tasks, owner views, reference lookups and geohash discovery.


## Deployment

The app is deployed with AWS Amplify Hosting. `amplify.yml` deploys the backend and then builds the frontend on each push to the connected branch.

## What we liked about AWS

- **AWS Amplify:** Frontend hosting and deployment in one place. It made connecting the frontend to backend resources easier, and automated deployments simplified updates during development.
- **AWS Lambda:** The serverless model let us separate operations such as accepting pickups, handling OTPs, managing shelter requests and updating inventory. This kept the backend modular and manageable.
- **Amazon DynamoDB:** Conditional writes and transactions were among the most useful features. They let us handle simultaneous volunteer requests, prevent duplicate reservations and keep stock from going negative.
- **AWS AppSync:** Real-time synchronisation kept users updated on donation status, inventory and delivery requests.
- **DynamoDB Streams:** Captured database changes for event-driven updates without continuously polling the database.
- **Amazon EventBridge Scheduler:** Automatically released abandoned reservations after two hours, with no manual work.

Overall, AWS gave us the flexibility to split ShelterSync into small operations, manage data securely and build an event-driven system. The documentation and service integrations helped us understand how the pieces work together on a real coordination problem.
