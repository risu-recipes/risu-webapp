import type { RecipeStub } from "@risu/shared/recipe";
import type { FC } from "react";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ownerName } from "../../../utils/ownerName";

interface StubCardProps {
  stub: RecipeStub;
}

/** A saved recipe that is deleted or private now; it opens the page where the viewer can ask for it back or remove it. */
export const StubCard: FC<StubCardProps> = ({ stub }) => {
  const { t } = useTranslation("home");
  return (
    <Link to={`/recipe/${stub.id}`} className="block min-w-0">
      <div className="photo aspect-4/3 w-full rounded-card" aria-hidden>
        <Lock className="size-8" strokeWidth={1.5} />
      </div>
      <h2 className="row-title mt-2 truncate">{stub.title}</h2>
      <p className="text-muted flex items-center gap-1 text-xs">
        <span className="truncate">{t("recipeCard.by", { name: ownerName(stub.owner.id, stub.owner.displayName) })}</span>
        <span aria-hidden="true">·</span>
        <span>{stub.deletedAt ? t("recipeCard.deleted") : t("recipeCard.unavailable")}</span>
      </p>
    </Link>
  );
};
