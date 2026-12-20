import { SchedulerClient, CreateScheduleCommand, DeleteScheduleCommand } from "@aws-sdk/client-scheduler";
import { RADIUS_EXPANSION_INTERVAL_MINUTES } from "./escalation";

const scheduler = new SchedulerClient({});

export async function scheduleClaimTimeout(claimId: string, expiresAtSec: number) {
  if (!process.env.RELEASE_RESERVATION_ARN || !process.env.SCHEDULER_ROLE_ARN) return;
  const at = new Date(expiresAtSec * 1000).toISOString().slice(0, 19);
  await scheduler.send(
    new CreateScheduleCommand({
      Name: `claim-timeout-${claimId}`,
      ScheduleExpression: `at(${at})`,
      FlexibleTimeWindow: { Mode: "OFF" },
      ActionAfterCompletion: "DELETE",
      Target: {
        Arn: process.env.RELEASE_RESERVATION_ARN,
        RoleArn: process.env.SCHEDULER_ROLE_ARN,
        Input: JSON.stringify({ claimId }),
      },
    })
  );
}

export async function deleteClaimTimeout(claimId: string) {
  try {
    await scheduler.send(new DeleteScheduleCommand({ Name: `claim-timeout-${claimId}` }));
  } catch {}
}

export async function schedulePickupRadiusExpansion(
  pickupId: string,
  donorId: string,
  intervalMinutes: number = RADIUS_EXPANSION_INTERVAL_MINUTES
) {
  if (!process.env.EXPAND_RADIUS_ARN || !process.env.EXPAND_SCHEDULER_ROLE_ARN) return;
  const startDate = new Date(Date.now() + intervalMinutes * 60 * 1000);
  try {
    await scheduler.send(
      new CreateScheduleCommand({
        Name: `pickup-expand-${pickupId}`,
        ScheduleExpression: `rate(${intervalMinutes} minutes)`,
        StartDate: startDate,
        FlexibleTimeWindow: { Mode: "OFF" },
        Target: {
          Arn: process.env.EXPAND_RADIUS_ARN,
          RoleArn: process.env.EXPAND_SCHEDULER_ROLE_ARN,
          Input: JSON.stringify({ donorId, pickupId }),
        },
      })
    );
  } catch (err: any) {
    if (err?.name === "ConflictException") return;
    throw err;
  }
}

export async function deletePickupRadiusExpansion(pickupId: string) {
  try {
    await scheduler.send(new DeleteScheduleCommand({ Name: `pickup-expand-${pickupId}` }));
  } catch {}
}
