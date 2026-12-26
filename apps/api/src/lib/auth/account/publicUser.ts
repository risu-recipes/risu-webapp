import type { PublicUser } from "@risu/shared/user";
import type { AuthUser } from "../types";
import { unitSystems } from "@risu/shared/units";
import { isAdmin, planViews, themes } from "@risu/shared/user";

export function toPublicUser(user: AuthUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    username: user.username ?? "",
    displayName: (user.displayName as string | null | undefined) ?? null,
    bio: (user.bio as string | null | undefined) ?? null,
    locale: (user.locale as string | null | undefined) ?? null,
    timezone: (user.timezone as string | null | undefined) ?? null,
    units: unitSystems.find((units) => units === user.units) ?? "original",
    theme: themes.find((theme) => theme === user.theme) ?? "system",
    showNutrition: user.showNutrition !== false,
    planView: planViews.find((view) => view === user.planView) ?? "week",
    image: user.image ?? null,
    emailVerified: user.emailVerified === true,
    twoFactorEnabled: user.twoFactorEnabled === true,
    role: isAdmin(user) ? "admin" : "user",
    createdAt: user.createdAt.toISOString(),
  };
}
