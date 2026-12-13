import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "auto-sync broker APIs",
  { minutes: 30 },
  internal.brokerSync.runScheduledBrokerSync
);

crons.interval(
  "expire stale pending payments",
  { hours: 6 },
  internal.billing.expireStalePendingPayments
);

crons.interval(
  "daily otp cleanup",
  { hours: 24 },
  internal.billing.cleanupExpiredOtps
);

crons.interval(
  "daily subscription lifecycle and reminders",
  { hours: 24 },
  internal.billing.processSubscriptionLifecycle
);

export default crons;
