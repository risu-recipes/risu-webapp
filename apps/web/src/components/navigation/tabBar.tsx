import type { FC } from "react";
import type { NavItem } from "./navItems";
import { buttonVariants } from "@heroui/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router";
import { NAV_ITEMS, navAriaLabel, NavIcon, useIsVisitor, useNavCounts, useNavItemClassName, VISITOR_NAV_ITEMS } from "./navItems";

const Tab: FC<{ item: NavItem; count: number }> = ({ item, count }) => {
  const { t } = useTranslation();
  const className = useNavItemClassName(item, "tab-bar__item");
  return (
    <NavLink to={item.to} end aria-label={navAriaLabel(item, count, t)} className={className}>
      <NavIcon item={item} count={count} />
      {t(`nav.${item.labelKey}`)}
    </NavLink>
  );
};

/** Bottom navigation on mobile, with the raised add button in the middle. */
export const TabBar: FC = () => {
  const { t } = useTranslation();
  const isVisitor = useIsVisitor();
  const counts = useNavCounts();
  const [recipes, plan, ...rest] = NAV_ITEMS;

  if (isVisitor) {
    return (
      <nav aria-label={t("nav.main")} className="tab-bar tab-bar--visitor">
        {VISITOR_NAV_ITEMS.map((item) => (
          <Tab key={item.to} item={item} count={counts[item.to] ?? 0} />
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label={t("nav.main")} className="tab-bar">
      <Tab item={recipes} count={0} />
      <Tab item={plan} count={0} />
      <Link
        to="/add-recipe"
        aria-label={t("nav.addRecipe")}
        className={`${buttonVariants({ isIconOnly: true, size: "lg" })} justify-self-center`}
      >
        <Plus />
      </Link>
      {rest.map((item) => (
        <Tab key={item.to} item={item} count={counts[item.to] ?? 0} />
      ))}
    </nav>
  );
};
