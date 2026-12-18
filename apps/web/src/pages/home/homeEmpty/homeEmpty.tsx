import type { FC } from "react";
import type { EmptyKind } from "../recipeFilter/filterDisplay";
import { Button, buttonVariants } from "@heroui/react";
import { ChefHat, Search, SlidersHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageState } from "../../../components/pageState/pageState";

interface HomeEmptyProps {
  kind: EmptyKind;
  search: string;
  /** Visitors cannot add recipes. */
  canAdd: boolean;
  onClearSearch: () => void;
  onResetFilters: () => void;
}

/** What the recipe list says when it has nothing to show, and what to do about it. */
export const HomeEmpty: FC<HomeEmptyProps> = ({ kind, search, canAdd, onClearSearch, onResetFilters }) => {
  const { t } = useTranslation("home");

  if (kind === "search") {
    return (
      <PageState
        icon={Search}
        title={t("empty.search.title", { search })}
        actions={<Button variant="primary" onPress={onClearSearch}>{t("empty.search.clear")}</Button>}
      >
        {t("empty.search.description")}
      </PageState>
    );
  }

  if (kind === "filters") {
    return (
      <PageState
        icon={SlidersHorizontal}
        title={t("empty.filters.title")}
        actions={<Button variant="primary" onPress={onResetFilters}>{t("empty.filters.reset")}</Button>}
      >
        {t("empty.filters.description")}
      </PageState>
    );
  }

  return (
    <PageState
      icon={ChefHat}
      title={t("empty.none.title")}
      actions={canAdd && (
        <Link to="/add-recipe" className={buttonVariants({ variant: "primary" })}>
          {t("empty.none.add")}
        </Link>
      )}
    >
      {canAdd ? t("empty.none.description") : t("empty.none.descriptionVisitor")}
    </PageState>
  );
};
