import { deletedUserId } from "@risu/shared/user";
import { i18n } from "../i18n/i18n";

/** The server names deleted users "Deleted user" in English, also in snapshots: translate by id */
export function ownerName(ownerId: string | null | undefined, name: string): string {
  return ownerId === deletedUserId ? i18n.t("common:deletedUser") : name;
}
