import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";
import { ServerName } from "@/components/badges/serverName/serverName";
import { ProfileLink } from "@/components/navigation/profileLink/profileLink";
import { EntryPhoto } from "../entryPhoto/entryPhoto";
import { entryFacts } from "../utils/entryFacts";
import { entryRecipeOf } from "../utils/entryRecipe";
import { entryAddedBy, entrySubtitle } from "../utils/entrySubtitle";

interface EntryHeadProps {
  entry: MealPlanEntry;
  isShared: boolean;
  /** The viewer has made it one of their own recipes */
  isSaved: boolean;
}

/** What is planned, where it is from and who or what planned it */
export const EntryHead: FC<EntryHeadProps> = ({ entry, isShared, isSaved }) => {
  const { t } = useTranslation("mealPlan");
  const shown = entryRecipeOf(entry);
  const subtitle = entrySubtitle(entry, isShared);
  const addedBy = entryAddedBy(entry, isShared);
  const facts = entryFacts(entry);
  return (
    <div className="flex items-center gap-4">
      {shown && <EntryPhoto recipe={shown.recipe} className="rounded-card size-16" />}
      <div className="min-w-0">
        <p className="row-title">{entry.title}</p>
        {entry.copy && (
          <p className="hint flex items-center gap-1">
            <ServerName server={entry.copy.server} />
            {!isSaved && <span className="shrink-0">{`· ${t("entrySheet.notSaved")}`}</span>}
          </p>
        )}
        {facts && <p className="hint">{facts}</p>}
        {addedBy ? (
          <p className="hint">
            <Trans t={t} i18nKey="entry.addedByLink" values={{ name: addedBy.displayName }} components={{ person: <ProfileLink userId={addedBy.userId} username={addedBy.username} /> }} />
          </p>
        ) : (
          subtitle && <p className="hint">{subtitle}</p>
        )}
      </div>
    </div>
  );
};
