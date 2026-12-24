import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { deletedUserId } from "@risu/shared/user";
import { Bookmark, Check, Lock, Send, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AsyncButton } from "../../../components/asyncButton/asyncButton";
import { ErrorState } from "../../../components/errorState/errorState";
import { PageLoading } from "../../../components/loading/pageLoading";
import { RecipeGone } from "../../../components/recipeGone/recipeGone";
import { SubPage } from "../../../components/subPage/subPage";
import { UserAvatar } from "../../../components/userAvatar/userAvatar";
import { useLive } from "../../../contexts/liveContext";
import { ownerName } from "../../../utils/ownerName";
import { useSavedEntry } from "./useSavedEntry";

interface UnavailableRecipeProps {
  /** The id in the address */
  id: string;
}

/**
 * A recipe that cannot be opened. A saved one stays in the list: the viewer can ask its owner to make it
 * public again (unless it was deleted), or remove it. Anything else was deleted or is not shared with the viewer; the API answers
 * 404 for both, so only a live delete event tells it was deleted.
 */
export const UnavailableRecipe: FC<UnavailableRecipeProps> = ({ id }) => {
  const { t } = useTranslation("recipe");
  const { entry, error, retry, isLoading, isPending, hasAsked, ask, remove } = useSavedEntry(id);
  const { deletedRecipeIds } = useLive();

  if (isLoading) {
    return <PageLoading />;
  }
  if (error) {
    return <ErrorState onRetry={retry} />;
  }
  if (!entry) {
    return <RecipeGone deleted={deletedRecipeIds?.includes(id) ?? false} />;
  }
  const name = ownerName(entry.owner.id, entry.owner.displayName);
  const isDeleted = Boolean(entry.deletedAt);
  // The API knows when asking is pointless: the account or the recipe is gone, or it is only hidden for now (owner suspended)
  const canAsk = entry.askable;
  const description = isDeleted
    ? t("unavailable.descriptionDeleted", { name })
    : canAsk
      ? t("unavailable.description", { name })
      : entry.owner.id === deletedUserId
        ? t("unavailable.descriptionGone")
        : t("unavailable.descriptionHidden");

  return (
    <SubPage pageFooter={false} title={t("unavailable.pageTitle")} backTo="/">
      <Card className="items-center gap-3 text-center">
        {isDeleted ? <Trash2 className="text-muted size-10" strokeWidth={1.5} aria-hidden /> : <Lock className="text-muted size-10" strokeWidth={1.5} aria-hidden />}
        <h1 className="section-title">{isDeleted ? t("unavailable.titleDeleted") : t("unavailable.title")}</h1>
        <p className="hint">{description}</p>
        <div className="flex items-center gap-2 text-sm">
          <UserAvatar size="sm" name={name} />
          <span>{t("unavailable.titleBy", { title: entry.title, name })}</span>
        </div>
        {canAsk &&
          (hasAsked ? (
            <>
              <Button fullWidth variant="secondary" isDisabled>
                <Check />
                {t("unavailable.requestSent")}
              </Button>
              <p className="hint">{t("unavailable.afterAsking", { name })}</p>
            </>
          ) : (
            <AsyncButton fullWidth variant="primary" onPress={ask}>
              <Send />
              {t("unavailable.ask", { name })}
            </AsyncButton>
          ))}
        <Button fullWidth variant="danger-soft" isPending={isPending} onPress={() => void remove()}>
          <Bookmark />
          {t("unavailable.remove")}
        </Button>
      </Card>
    </SubPage>
  );
};
