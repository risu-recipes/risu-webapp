import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { SearchX, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageState } from "@/components/states/pageState/pageState";

interface RecipeGoneProps {
  /** Known to be deleted (a live delete event came while it was open); otherwise it may only not be shared with the viewer */
  deleted: boolean;
}

/** Shown for a recipe the viewer cannot open: deleted, or not (or no longer) shared with them. */
export const RecipeGone: FC<RecipeGoneProps> = ({ deleted }) => {
  const { t } = useTranslation(["recipe", "common"]);
  const texts = deleted ? "deleted" : "notAvailable";
  return (
    <PageState
      icon={deleted ? Trash2 : SearchX}
      title={t(`${texts}.title`)}
      actions={(
        <Link to="/" className={buttonVariants({ variant: "primary" })}>
          {t("common:actions.backToRecipes")}
        </Link>
      )}
    >
      {t(`${texts}.description`)}
    </PageState>
  );
};
