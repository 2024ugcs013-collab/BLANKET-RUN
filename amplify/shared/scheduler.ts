import { SchedulerClient, CreateScheduleCommand, DeleteScheduleCommand } from "@aws-sdk/client-scheduler";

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