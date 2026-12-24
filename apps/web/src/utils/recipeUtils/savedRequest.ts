import { dayMs } from "@risu/shared/calendarDate";
import { publicRequestDays } from "@risu/shared/recipe";

/** The API takes one request per recipe in `publicRequestDays`, so a recent one means the viewer already asked */
export function askedRecently(requestedAt: string | null, now = Date.now()): boolean {
  return requestedAt !== null && now - new Date(requestedAt).getTime() < publicRequestDays * dayMs;
}
