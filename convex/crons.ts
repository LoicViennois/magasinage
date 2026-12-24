import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "forget old applied changes",
  { hours: 24 },
  internal.appliedChanges.purge,
  {},
);

export default crons;
