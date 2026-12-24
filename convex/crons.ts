import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Dates are UTC days, so availability changes just after midnight UTC.
crons.daily("refresh tool availability", { hourUTC: 0, minuteUTC: 1 }, internal.tools.refreshAvailability, {});

export default crons;
