import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { AccessArea } from "@risu/shared/mcpAccess";
import type { LucideIcon } from "lucide-react";
import { accessAreas, accessOfScopes } from "@risu/shared/mcpAccess";
import { Bell, BookOpen, CalendarDays, House, Link, ShieldCheck, ShoppingCart, User } from "lucide-react";

/** The icon of each area, as on the consent screen */
export const areaIcons: Record<AccessArea, LucideIcon> = {
  recipes: BookOpen,
  meal_plan: CalendarDays,
  shopping_list: ShoppingCart,
  household: House,
  notifications: Bell,
  profile: User,
  share_links: Link,
  admin: ShieldCheck,
};

/** The areas with access, for a summary line ("Recipes: Read and write, Profile: Read") */
export function grantedAreas(scopes: readonly ApiKeyScope[]) {
  const access = accessOfScopes(scopes);
  return [...accessAreas, "admin" as const]
    .filter((area) => access[area] !== "off")
    .map((area) => ({ area, level: access[area] }));
}

/** The first letter of an app's name for its tile; apps never get a logo, since the name is their own claim */
export function initialOf(name: string): string {
  return [...name.trim()][0]?.toUpperCase() ?? "?";
}
