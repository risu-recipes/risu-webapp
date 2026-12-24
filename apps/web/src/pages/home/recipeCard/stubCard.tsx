import type { RecipeStub } from "@risu/shared/recipe";
import type { FC } from "react";
import type { RecipeView } from "../../../hooks/useRecipeView";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { RecipeRowLink, recipeRowPhoto } from "../../../components/recipeRow/recipeRowLink";
import { ownerName } from "../../../utils/ownerName";

interface StubCardProps {
  stub: RecipeStub;
  view?: RecipeView;
}

/** A saved recipe that is deleted or private now; it opens the page where the viewer can ask for it back or remove it. */
export const StubCard: FC<StubCardProps> = ({ stub, view = "cards" }) => {
  const { t } = useTranslation("home");
  const by = <span className="truncate">{t("recipeCard.by", { name: ownerName(stub.owner.id, stub.owner.displayName) })}</span>;
  const state = <span>{stub.deletedAt ? t("recipeCard.deleted") : t("recipeCard.unavailable")}</span>;
  if (view === "list") {
    return (
      <div className="list-row">
        <RecipeRowLink to={`/recipe/${stub.id}`} photo={<div className={`photo ${recipeRowPhoto.className}`} aria-hidden><Lock className={recipeRowPhoto.iconClassName} strokeWidth={1.5} /></div>}>
          <h2 className="row-title line-clamp-2">{stub.title}</h2>
          <span className="recipe-row__facts">
            {by}
            <span aria-hidden="true">·</span>
            {state}
          </span>
        </RecipeRowLink>
      </div>
    );
  }
  return (
    <Link to={`/recipe/${stub.id}`} className="block min-w-0">
      <div className="photo aspect-4/3 w-full rounded-card" aria-hidden>
        <Lock className="size-8" strokeWidth={1.5} />
      </div>
      <h2 className="row-title mt-2 truncate">{stub.title}</h2>
      <p className="text-muted flex items-center gap-1 text-xs">
        {by}
        <span aria-hidden="true">·</span>
        {state}
      </p>
    </Link>
  );
};
