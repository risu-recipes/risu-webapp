import type { SQL } from "drizzle-orm";
import { dayMs } from "@risu/shared/calendarDate";
import { gt, isNull, or } from "drizzle-orm";
import { peers } from "../../db/schema";

/** Recipes of a server that has not answered for this long are left out: nobody could open them */
const hideAfterMs = 7 * dayMs;

/** For a query on `peers`: the servers whose recipes are shown */
export const isAnswering = (now = new Date()): SQL => or(isNull(peers.failingSince), gt(peers.failingSince, new Date(now.getTime() - hideAfterMs)))!;
