import type { TFunction } from "i18next";
import type { LucideIcon } from "lucide-react";
import type { FC } from "react";
import { Badge } from "@heroui/react";
import { CalendarDays, Compass, CookingPot, Settings, ShoppingCart } from "lucide-react";
import { useLocation } from "react-router";
import { useAuth } from "../../contexts/authContext";
import { useShoppingList } from "../../contexts/shoppingListContext";
import { useUnreadNotifications } from "../../hooks/useUnreadNotifications";
import { countOpenItems } from "../../pages/shoppingList/utils/shoppingListUtils";

export interface NavItem {
  to: string;
  /** Key of the label in `common:nav`. */
  labelKey: "recipes" | "discover" | "plan" | "shopping" | "settings";
  icon: LucideIcon;
  /** Other pages reached from this one, where its tab stays highlighted (they have no tab of their own). */
  activeOn?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", labelKey: "recipes", icon: CookingPot, activeOn: ["/discover"] },
  { to: "/meal-plan", labelKey: "plan", icon: CalendarDays },
  { to: "/shopping-list", labelKey: "shopping", icon: ShoppingCart },
  { to: "/settings", labelKey: "settings", icon: Settings },
];

/** Visitors get Discover, the public recipes and collections, and the settings. */
export const VISITOR_NAV_ITEMS: NavItem[] = [
  { to: "/discover", labelKey: "discover", icon: Compass },
  { to: "/settings", labelKey: "settings", icon: Settings },
];

/**
 * Class name of a nav link: `active` on its own page (as `NavLink` decides) and on the pages listed in `activeOn`.
 * Those only get the highlight, not `aria-current`, as the link does not lead to the page you are on.
 */
export const useNavItemClassName = (item: NavItem, base: string): ((state: { isActive: boolean }) => string) => {
  const { pathname } = useLocation();
  const isAlsoActive = item.activeOn?.includes(pathname) ?? false;
  return ({ isActive }) => (isActive || isAlsoActive ? `${base} active` : base);
};

/** Someone without an account; not while the session is still being read. */
export const useIsVisitor = (): boolean => {
  const { userLoggedIn, isLoading } = useAuth();
  return !isLoading && !userLoggedIn;
};

/** Number of shopping list items that are not ticked off yet. */
export const useOpenShoppingCount = (): number => {
  const { list } = useShoppingList();
  return countOpenItems(list);
};

/** The number each tab shows in its badge, by the tab's path; call once per navigation. */
export const useNavCounts = (): Record<string, number> => ({
  "/shopping-list": useOpenShoppingCount(),
  "/settings": useUnreadNotifications(),
});

/** What a screen reader says for the tab: the unread notifications are part of the Settings name. */
export const navAriaLabel = (item: NavItem, count: number, t: TFunction): string | undefined =>
  item.to === "/settings" && count > 0 ? t("nav.settingsUnread", { count }) : undefined;

const MAX_BADGE = 99;
const BADGED = { "/shopping-list": true, "/settings": true };

/** Nav icon, with the count of open items or unread notifications as a badge. */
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
