import { isApiRequestError } from "../../api/client";
import { i18n, intlLocale } from "../../i18n/i18n";

const minute = 60;
const hour = 60 * minute;
const day = 24 * hour;

/** "in 5 minutes", "in 3 hours": when a request may be sent again, always rounded up so it is never too early */
export function formatRetryWait(seconds: number): string {
  const formatter = new Intl.RelativeTimeFormat(intlLocale(), { numeric: "always" });
  if (seconds < minute) return formatter.format(Math.max(1, Math.ceil(seconds)), "second");
  if (seconds <= 90 * minute) return formatter.format(Math.ceil(seconds / minute), "minute");
  if (seconds < 2 * day) return formatter.format(Math.ceil(seconds / hour), "hour");
  return formatter.format(Math.ceil(seconds / day), "day");
}

/** A refusal because of a rate limit (429), whatever the limit */
export function isRateLimited(error: unknown): boolean {
  return isApiRequestError(error) && error.status === 429;
}

/** The wait of a 429 for a sentence like "Try again {{when}}.", or "later" when the server did not say */
export function retryWhen(error: unknown): string {
  const seconds = isApiRequestError(error) ? error.retryAfter : undefined;
  return seconds ? formatRetryWait(seconds) : i18n.t("common:retry.later");
}
