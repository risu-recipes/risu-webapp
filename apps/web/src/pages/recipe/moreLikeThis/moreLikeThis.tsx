import type { FC } from "react";
import { Separator } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useCallback, useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { getSimilarRecipes } from "../../../api/cook";
import { useAuth } from "../../../contexts/authContext";
import { useAsync } from "../../../hooks/useAsync";
import { useCategories } from "../../../hooks/useCategories";
import { withCategories } from "../../../utils/recipeUtils/recipeCategories";
import { similarResultsPath } from "../../whatCanICook/findParams";
import { MoreCard } from "./moreCard";
import { useNearScreen } from "./useNearScreen";

/** How many recipes the row shows; "See all" lists the others */
const shown = 8;

/** The row itself, once the end of the page is near: nothing while it loads, when nothing is similar and when it failed */
const MoreRow: FC<{ recipeId: string }> = ({ recipeId }) => {
  const { t } = useTranslation("recipe");
  const { user } = useAuth();
  const categories = useCategories();
  const load = useCallback(() => getSimilarRecipes([recipeId], { limit: shown }), [recipeId]);
  const { data } = useAsync(load);
  const headingId = useId();
  if (!data || data.matches.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <Separator className="mb-2" />
      <div className="flex items-center justify-between gap-3">
        <h2 id={headingId} className="section-title">{t("moreLikeThis.title")}</h2>
        {user && (
          <Link to={similarResultsPath(recipeId)} className="text-link flex items-center gap-1 text-sm">
            {t("moreLikeThis.seeAll")}
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      <ul className="scroll-row -mx-5 flex gap-3 px-5">
        {data.matches.map(({ recipe }) => <MoreCard key={recipe.id} recipe={withCategories(categories)(recipe)} viewerId={user?.id} />)}
      </ul>
    </section>
  );
};

/** "More like this" at the end of a recipe page: a row of similar recipes, loaded only when someone gets near it */
export const MoreLikeThis: FC<{ recipeId: string }> = ({ recipeId }) => {
  const { ref, isNear } = useNearScreen();
  return isNear ? <MoreRow recipeId={recipeId} /> : <div ref={ref} aria-hidden />;
};
