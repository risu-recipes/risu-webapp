import type { FC } from "react";
import type { TickSheetProps } from "../tickSheet/tickSheet";
import type { BatchCollectionsInput } from "@/api/recipeBatch";
import type { RecipeOverview } from "@/models/recipe";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { listCollectionContents } from "@/api/recipeBatch";
import { NewCollectionRow } from "@/components/collection/addToCollection/newCollectionRow";
import { PhotoRowsLoading } from "@/components/loading/photoRowsLoading";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { useLive } from "@/contexts/liveContext";
import { useAsync } from "@/hooks/useAsync";
import { idsOf } from "../selectionParts";
import { TickRow } from "../tickSheet/tickRow";
import { TickSheet } from "../tickSheet/tickSheet";

type CollectionsSheetProps = Pick<TickSheetProps, "isPending" | "onCancel"> & {
  recipes: RecipeOverview[];
  onApply: (changes: BatchCollectionsInput) => void;
};

/** A collection typed in here; like everything in the sheet it is only made with Apply */
interface NewCollection {
  key: number;
  name: string;
  isTicked: boolean;
}

/** The viewer's own collections the selected recipes are in, and new ones for them */
export const CollectionsSheet: FC<CollectionsSheetProps> = ({ recipes, onApply, ...sheet }) => {
  const { t } = useTranslation("community");
  const { collections: liveVersion } = useLive();
  const { data, isLoading, error, retry } = useAsync(listCollectionContents, liveVersion);
  const [created, setCreated] = useState<NewCollection[]>([]);
  const [typedName, setTypedName] = useState("");
  // A name that still stands in the field counts, too: Apply would otherwise drop it without a word
  const newNames = [...created.filter((collection) => collection.isTicked).map(({ name }) => name), typedName.trim()].filter(Boolean);
  const recipeIds = idsOf(recipes);

  const options = (data ?? []).map(({ id, name, recipeIds: inside }) => {
    const insideIds = new Set(inside);
    return { id, name, holders: recipeIds.filter((recipeId) => insideIds.has(recipeId)) };
  });
  const create = (name: string) => {
    setCreated((current) => [...current, { key: current.length, name, isTicked: true }]);
    return Promise.resolve(true);
  };
  const toggle = (key: number) => setCreated((current) => current.map((collection) => (collection.key === key ? { ...collection, isTicked: !collection.isTicked } : collection)));

  const placeholder = isLoading
    ? <PhotoRowsLoading count={3} lead="checkbox" hasNewButton />
    : error !== undefined ? <div className="p-3"><SectionError variant="plain" onRetry={retry} /></div> : undefined;

  return (
    <TickSheet
      options={options}
      recipeIds={recipeIds}
      hasOtherChanges={newNames.length > 0}
      onApply={(changes) => onApply({ ...changes, create: newNames.map((name) => ({ name, recipeIds })) })}
      placeholder={placeholder}
      {...sheet}
    >
      {data && (
        <>
          {data.length === 0 && created.length === 0 && <p className="hint p-3">{t("addToCollection.empty")}</p>}
          {created.map(({ key, name, isTicked }) => (
            <TickRow key={key} name={name} tick={isTicked ? "all" : "none"} holding={0} total={recipeIds.length} onTap={() => toggle(key)} />
          ))}
          <NewCollectionRow isPending={false} onCreate={create} onType={setTypedName} />
        </>
      )}
    </TickSheet>
  );
};
