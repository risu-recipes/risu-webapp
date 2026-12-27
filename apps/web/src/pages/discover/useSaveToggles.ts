import { useState } from "react";
import { useTranslation } from "react-i18next";
import { saveCollection, unsaveCollection } from "@/api/collections";
import { useToastAction } from "@/hooks/useToastAction";

/** The list is not reloaded after a press, so the choice is kept here and wins over the loaded value */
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
