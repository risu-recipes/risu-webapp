import { deletedUserId } from "@risu/shared/user";
import { i18n } from "../i18n/i18n";

/**
 * The name to show for whoever owns (or owned) a recipe. The server names the placeholder account of deleted
 * users "Deleted user" in English, also in the name snapshots it keeps next to that id (saved entries, the
 * "based on" of copies), so the name is translated whenever the id is the placeholder's.
 */
export function ownerName(ownerId: string | null | undefined, name: string): string {
  return ownerId === deletedUserId ? i18n.t("common:deletedUser") : name;
}
