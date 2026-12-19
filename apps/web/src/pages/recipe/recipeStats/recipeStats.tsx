import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { Surface } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { formatRating, formatRecipeMeta } from "../../../utils/recipeUtils/recipeLabels";

interface RecipeStatsProps {
  recipe: Recipe;
  /** The owner sees their own rating; others see the community's on public recipes. */
  isOwner: boolean;
}

export const RecipeStats: FC<RecipeStatsProps> = ({ recipe, isOwner }) => {
  const { t } = useTranslation("recipe");
  const meta = formatRecipeMeta(recipe);
  const stats = [
    // Not filled in or not rated yet: a dash, in the plain text colour
    { id: "prep", label: t("stats.prep"), value: meta.prep ?? "–" },
    { id: "cook", label: t("stats.cook"), value: meta.cook ?? "–" },
    { id: "level", label: t("stats.level"), value: meta.level ?? "–" },
    ...(isOwner ? [{ id: "rating", label: t("stats.rating"), value: meta.rating ?? "–", isAccent: !!meta.rating }] : []),
    ...(!isOwner && recipe.visibility === "public"
      ? [{ id: "community", label: t("stats.community"), value: formatRating(recipe.community.average) ?? "–", isAccent: !!recipe.community.average }]
      : []),
  ];

  return (
    <div className="grid auto-cols-fr grid-flow-col gap-2">
      {stats.map(({ id, label, value, isAccent }) => (
        <Surface key={id} className="stat-tile">
          <p className="text-muted text-xs">{label}</p>
          <p className={`text-sm font-bold ${isAccent ? "text-accent-ink" : ""}`}>
            {value}
          </p>
        </Surface>
      ))}
    </div>
  );
};
