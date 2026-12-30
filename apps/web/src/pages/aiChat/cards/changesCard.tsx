import type { FC } from "react";
import type { RecipeDraft } from "@/models/recipe";
import type { AttachedRecipe } from "@/utils/aiChat/aiChat";
import { Button, buttonVariants, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { recipeChanges } from "@/utils/aiChat/recipeChanges";
import { ChangeLine } from "./changeLine";
import { ChatRecipePhoto } from "./chatRecipePhoto";
import { useSaveSuggestion } from "./useSaveSuggestion";

interface ChangesCardProps {
  messageId: string;
  content: RecipeDraft;
  of: AttachedRecipe;
  saved?: AttachedRecipe;
  /** A later card has these changes too */
  isOutdated: boolean;
}

export const ChangesCard: FC<ChangesCardProps> = ({ messageId, content, of, saved, isOutdated }) => {
  const { t } = useTranslation("ai");
  const navigate = useNavigate();
  const { isPending, saveChanges, saveCopy } = useSaveSuggestion(messageId);
  const openInEditor = () => navigate(`/edit/${of.id}`, { state: { changed: { messageId, recipe: content, baseUpdatedAt: of.updatedAt } } });

  return (
    <Card className="gap-0 p-0">
      <div className="flex items-center gap-3 px-4 py-3">
        <ChatRecipePhoto content={of.content} stored={of} className="size-10 shrink-0 rounded-md" iconClassName="size-5" />
        <h2 className="row-title min-w-0 flex-1">{of.content.title}</h2>
      </div>
      {recipeChanges(of.content, content).map(({ id, title, changes }) => (
        <section key={id} className="border-separator flex flex-col gap-1 border-t px-4 py-3">
          <h3 className="hint font-bold">{title}</h3>
          {changes.map((change) => <ChangeLine key={change.id} change={change} />)}
        </section>
      ))}
      {saved
        ? <div className="flex px-3 pb-3"><Link to={`/recipe/${saved.id}`} className={buttonVariants({ variant: "secondary", className: "flex-1" })}>{t("chat.openRecipe")}</Link></div>
        : !isOutdated && (
            <div className="flex flex-wrap gap-2 px-3 pb-3">
              {of.ownerName === null
                ? (
                    <>
                      <Button variant="secondary" className="flex-1" isDisabled={isPending} onPress={() => void openInEditor()}>{t("chat.openInEditor")}</Button>
                      <Button variant="primary" className="flex-1" isPending={isPending} onPress={() => void saveChanges(content, of)}>{t("chat.saveChanges")}</Button>
                    </>
                  )
                : (
                    <>
                      <Button variant="primary" fullWidth isPending={isPending} onPress={() => void saveCopy(content, of)}>{t("chat.saveCopy")}</Button>
                      <p className="hint w-full text-center">{t("chat.originalStays", { name: of.ownerName })}</p>
                    </>
                  )}
            </div>
          )}
    </Card>
  );
};
