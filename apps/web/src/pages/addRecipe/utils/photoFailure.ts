import { i18n } from "../../../i18n/i18n";
import { isRateLimited, retryWhen } from "../../../utils/retryWait/retryWait";

/** What the editor says when the recipe was saved but a photo was not: the upload limit says when to try again */
export function photoFailureMessage(error: unknown): string {
  return isRateLimited(error) ? i18n.t("editor:page.photoRateLimited", { when: retryWhen(error) }) : i18n.t("editor:page.photoFailed");
}
