import type { FC } from "react";
import type { SuggestedRecipe } from "@/utils/aiChat/aiChat";
import { Button, buttonVariants, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { formatMakes } from "@/utils/recipeUtils/formatMakes";
import { formatRecipeMeta } from "@/utils/recipeUtils/recipeFacts";
import { ChatRecipePhoto } from "./chatRecipePhoto";
import { useSaveSuggestion } from "./useSaveSuggestion";

interface NewRecipeCardProps {
  messageId: string;
  recipe: SuggestedRecipe;
  isLast: boolean;
}

export const NewRecipeCard: FC<NewRecipeCardProps> = ({ messageId, recipe: { content, saved }, isLast }) => {
  const { t } = useTranslation("ai");
  const { isPending, saveNew } = useSaveSuggestion(messageId);
  const { total, level } = formatRecipeMeta(content);
  const facts = [formatMakes(content.amountsTo), total, level].filter(Boolean).join(" · ");
  const ingredients = content.ingredientCategories.reduce((sum, group) => sum + group.ingredients.length, 0);
  const steps = content.stepCategories.reduce((sum, group) => sum + group.steps.length, 0);
  const viewClass = buttonVariants({ variant: "secondary", className: "flex-1" });

  return (
    <Card className="gap-3 p-3">
      <div className="flex items-center gap-3">
        <ChatRecipePhoto content={content} stored={saved} className="rounded-control size-16 shrink-0" iconClassName="size-6" />
        <div className="min-w-0 flex-1">
          <h2 className="row-title">{content.title}</h2>
          <p className="hint">{facts}</p>
          <p className="hint">{`${t("chat.ingredients", { count: ingredients })} · ${t("chat.steps", { count: steps })}`}</p>
        </div>
      </div>
      {saved
        ? <div className="flex"><Link to={`/recipe/${saved.id}`} className={viewClass}>{t("chat.openRecipe")}</Link></div>
        : (
            <div className="flex gap-2">
              <Link to={`/ai-chat/recipe/${messageId}`} className={viewClass} aria-label={t("chat.viewTitle", { title: content.title })}>{t("chat.view")}</Link>
              <Button variant={isLast ? "primary" : "secondary"} className="flex-1" isPending={isPending} onPress={() => void saveNew(content)}>{t("chat.saveRecipe")}</Button>
            </div>
          )}
    </Card>
  );
};
