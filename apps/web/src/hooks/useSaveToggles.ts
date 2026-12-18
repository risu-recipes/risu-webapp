import { useState } from "react";
import { useTranslation } from "react-i18next";
import { saveCollection, unsaveCollection } from "../api/collections";
import { saveRecipe, unsaveRecipe } from "../api/saved";
import { useToastAction } from "./useToastAction";

/**
 * Save buttons on cards of a list that is not reloaded after each press: what the person chose is
 * remembered here and wins over the loaded value.
 */
export function useSaveToggles() {
  const { t } = useTranslation("community");
  const { isPending, run } = useToastAction();
  const [chosen, setChosen] = useState<Record<string, boolean>>({});

  const toggle = async (key: string, isSaved: boolean, save: () => Promise<unknown>, unsave: () => Promise<unknown>) => {
    const next = !isSaved;
    if (await run(next ? save : unsave, { failure: t("discover.errorSave") })) {
      setChosen((current) => ({ ...current, [key]: next }));
    }
  };

  return {
    isPending,
    isRecipeSaved: (id: string, loaded: boolean | undefined) => chosen[`recipe:${id}`] ?? loaded ?? false,
    isCollectionSaved: (id: string, loaded: boolean) => chosen[`collection:${id}`] ?? loaded,
    toggleRecipe: (id: string, isSaved: boolean) => toggle(`recipe:${id}`, isSaved, () => saveRecipe(id), () => unsaveRecipe(id)),
    toggleCollection: (id: string, isSaved: boolean) => toggle(`collection:${id}`, isSaved, () => saveCollection(id), () => unsaveCollection(id)),
  };
}
