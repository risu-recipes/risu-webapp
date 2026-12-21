import type { FC } from "react";
import type { NavItem } from "./navItems";
import { buttonVariants } from "@heroui/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router";
import { NAV_ITEMS, navAriaLabel, NavIcon, useIsVisitor, useNavCounts, useNavItemClassName, VISITOR_NAV_ITEMS } from "./navItems";

const TopNavItem: FC<{ item: NavItem; count: number }> = ({ item, count }) => {
  const { t } = useTranslation();
  const className = useNavItemClassName(item, "top-nav__item");
  return (
    <NavLink
      to={item.to}
      end
      aria-label={navAriaLabel(item, count, t) ?? t(`nav.${item.labelKey}`)}
      title={t(`nav.${item.labelKey}`)}
      className={className}
    >
      <NavIcon item={item} count={count} />
      <span className="top-nav__label">{t(`nav.${item.labelKey}`)}</span>
    </NavLink>
  );
};

/** Top navigation bar on desktop. */
export const TopNav: FC = () => {
  const { t } = useTranslation();
  const isVisitor = useIsVisitor();
  const counts = useNavCounts();
  const items = isVisitor ? VISITOR_NAV_ITEMS : NAV_ITEMS;

  return (
    <header className="top-nav">
      <div className="top-nav__inner">
        {/* The label is hidden at some widths, and the logo has an empty alt, so the link names itself */}
        <Link to="/" aria-label={t("appName")} className="flex items-center gap-2.5">
          <img src="/logo.svg" alt="" className="size-9" />
          <span className="top-nav__label section-title">
            {t("appName")}
          </span>
        </Link>
        <nav aria-label={t("nav.main")} className="flex flex-1 justify-end gap-1">
          {items.map((item) => (
            <TopNavItem key={item.to} item={item} count={counts[item.to] ?? 0} />
          ))}
        </nav>
        {!isVisitor && (
          <Link to="/add-recipe" aria-label={t("nav.addRecipe")} className={buttonVariants()}>
            <Plus />
            <span className="top-nav__label">{t("nav.addRecipe")}</span>
          </Link>
        )}
      </div>
    </header>
  );
};
