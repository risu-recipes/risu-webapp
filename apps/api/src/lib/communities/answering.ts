import type { SQL } from "drizzle-orm";
import { dayMs } from "@risu/shared/calendarDate";
import { gt, isNull, or } from "drizzle-orm";
import { peers } from "../../db/schema";

/** Servers that have not answered for this long are hidden, as nobody could open their recipes */
const hideAfterMs = 7 * dayMs;

export const isAnswering = (now = new Date()): SQL => or(isNull(peers.failingSince), gt(peers.failingSince, new Date(now.getTime() - hideAfterMs)))!;
