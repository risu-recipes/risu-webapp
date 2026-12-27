import { i18n } from "@/i18n/i18n";
import { isRateLimited, retryWhen } from "../retryWait";

export function photoFailureMessage(error: unknown): string {
  return isRateLimited(error) ? i18n.t("editor:page.photoRateLimited", { when: retryWhen(error) }) : i18n.t("editor:page.photoFailed");
}
