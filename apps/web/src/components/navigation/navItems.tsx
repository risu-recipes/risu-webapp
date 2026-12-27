import type { TFunction } from "i18next";
import type { LucideIcon } from "lucide-react";
import type { FC } from "react";
import { Badge } from "@heroui/react";
import { CalendarDays, Compass, CookingPot, Settings, ShoppingCart } from "lucide-react";
import { useLocation } from "react-router";
import { useAuth } from "@/contexts/authContext";
import { useShoppingList } from "@/contexts/shoppingListContext";
import { useUnreadNotifications } from "@/hooks/useUnreadNotifications";
import { countOpenItems } from "@/utils/shopping/shoppingListUtils";

export interface NavItem {
  to: string;
  labelKey: "recipes" | "discover" | "plan" | "shopping" | "settings";
  icon: LucideIcon;
  /** Pages without their own tab that keep this one highlighted */
  activeOn?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", labelKey: "recipes", icon: CookingPot, activeOn: ["/discover"] },
  { to: "/meal-plan", labelKey: "plan", icon: CalendarDays },
  { to: "/shopping-list", labelKey: "shopping", icon: ShoppingCart },
  { to: "/settings", labelKey: "settings", icon: Settings },
];

export const VISITOR_NAV_ITEMS: NavItem[] = [
  { to: "/discover", labelKey: "discover", icon: Compass },
  { to: "/settings", labelKey: "settings", icon: Settings },
];

/** activeOn pages get the highlight but no aria-current, as the link does not lead there */
export const useNavItemClassName = (item: NavItem, base: string): ((state: { isActive: boolean }) => string) => {
  const { pathname } = useLocation();
  const isAlsoActive = item.activeOn?.includes(pathname) ?? false;
  return ({ isActive }) => (isActive || isAlsoActive ? `${base} active` : base);
};

/** False while the session is still being read */
export const useIsVisitor = (): boolean => {
  const { userLoggedIn, isLoading } = useAuth();
  return !isLoading && !userLoggedIn;
};

export const useOpenShoppingCount = (): number => {
  const { list } = useShoppingList();
  return countOpenItems(list);
};

/** Keyed by tab path; call once per navigation */
export const useNavCounts = (): Record<string, number> => ({
  "/shopping-list": useOpenShoppingCount(),
  "/settings": useUnreadNotifications(),
});

export const navAriaLabel = (item: NavItem, count: number, t: TFunction): string | undefined =>
  item.to === "/settings" && count > 0 ? t("nav.settingsUnread", { count }) : undefined;

const MAX_BADGE = 99;
const BADGED = { "/shopping-list": true, "/settings": true };

export const NavIcon: FC<{ item: NavItem; count: number }> = ({ item, count }) => {
  const Icon = item.icon;
  if (!(item.to in BADGED) || count === 0) return <Icon />;
  return (
    <Badge.Anchor>
      <Icon />
      <Badge color="accent" size="sm">
        {count > MAX_BADGE ? `${MAX_BADGE}+` : count}
      </Badge>
    </Badge.Anchor>
  );
};
