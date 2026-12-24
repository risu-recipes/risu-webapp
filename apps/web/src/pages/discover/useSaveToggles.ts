import { useState } from "react";
import { useTranslation } from "react-i18next";
import { saveCollection, unsaveCollection } from "@/api/collections";
import { useToastAction } from "@/hooks/useToastAction";

/**
 * Save buttons on the collections of a list that is not reloaded after each press: what the person chose is
 * remembered here and wins over the loaded value.
 */
export function useSaveToggles() {
  const { t } = useTranslation("community");
  const { isPending, run } = useToastAction();
  const [chosen, setChosen] = useState<Record<string, boolean>>({});

  return {
    isPending,
    isCollectionSaved: (id: string, loaded: boolean) => chosen[id] ?? loaded,
    toggleCollection: async (id: string, isSaved: boolean) => {
      const next = !isSaved;
      if (await run(() => (next ? saveCollection(id) : unsaveCollection(id)), { failure: t("discover.errorSave") })) {
        setChosen((current) => ({ ...current, [id]: next }));
      }
    },
  };
}
