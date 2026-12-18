import type { AppContext } from "../../context";
import type { Viewer } from "../recipes/permissions";
import { CodedHttpException } from "../http/errors";
import { readSettings } from "./settings";

/** Instance-wide lists (categories, labels): for signed-in users, and for visitors while the admin allows public content */
export function assertCanBrowse(ctx: Pick<AppContext, "db" | "config">, viewer: Viewer): void {
  if (!viewer && !readSettings(ctx).publicContent) {
    throw new CodedHttpException(401, "unauthorized", "Sign in first");
  }
}
