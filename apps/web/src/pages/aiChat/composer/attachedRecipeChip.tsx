import type { FC } from "react";
import type { AttachedRecipe } from "@/utils/aiChat/aiChat";
import { Button } from "@heroui/react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ChatRecipePhoto } from "../cards/chatRecipePhoto";

interface AttachedRecipeChipProps {
  recipe: AttachedRecipe;
  onRemove: () => void;
}

export const AttachedRecipeChip: FC<AttachedRecipeChipProps> = ({ recipe, onRemove }) => {
  const { t } = useTranslation("ai");
  const { title } = recipe.content;
  return (
    <div className="chat-attachment">
      <ChatRecipePhoto content={recipe.content} stored={recipe} className="size-10 shrink-0 rounded-md" iconClassName="size-5" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{title}</p>
        <p className="hint">{recipe.ownerName === null ? t("chat.yourRecipe") : t("chat.byOwner", { name: recipe.ownerName })}</p>
      </div>
      <Button isIconOnly size="sm" variant="ghost" aria-label={t("chat.removeRecipe", { title })} onPress={onRemove}>
        <X />
      </Button>
    </div>
  );
};
