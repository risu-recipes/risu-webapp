import type { FC } from "react";
import type { CollectionsSource } from "@/utils/collections/collectionList";
import { useOverlayState } from "@heroui/react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CollectionCard } from "@/components/collection/collectionCard/collectionCard";
import { Content } from "@/components/layouts/content";
import { CardGrid } from "@/components/lists/cardGrid/cardGrid";
import { CardGridLoading } from "@/components/lists/cardGrid/cardGridLoading";
import { SelectButton } from "@/components/lists/selection/selectButton";
import { SelectionHeader } from "@/components/lists/selection/selectionHeader";
import { useFocusHandover } from "@/components/lists/selection/useFocusHandover";
import { useHoldToSelect } from "@/components/lists/selection/useHoldToSelect";
import { useSelection } from "@/components/lists/selection/useSelection";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAuth } from "@/contexts/authContext";
import { countHousehold, countSaved, emptyKind, filterCollections } from "@/utils/collections/collectionList";
import { NewCollectionSheet } from "../collectionForm/newCollectionSheet";
import { CollectionsBar } from "./collectionsBar/collectionsBar";
import { CollectionsToolbar } from "./collectionsToolbar";
import { EmptyCollections } from "./emptyCollections";
import { useCollections } from "./useCollections";

/** The recipe list with its first chip on: my collections and the ones I saved. */
export const CollectionsHome: FC = () => {
  const { t } = useTranslation(["community", "selection"]);
  const { user } = useAuth();
  const { items, isLoading, isError, retry, reload } = useCollections();
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<CollectionsSource>("all");
  const sheet = useOverlayState();
  const shown = useMemo(() => filterCollections(items, source, user?.id, search), [items, source, user?.id, search]);
  const selection = useSelection(items, shown, user !== null);
  const { isSelecting, end: endSelecting } = selection;
  const { startRef, stopRef } = useFocusHandover(isSelecting);
  const holdToSelect = useHoldToSelect(selection);

  // The page that says so has no bar to leave the selection with
  useEffect(() => {
    if (isError) endSelecting();
  }, [isError, endSelecting]);

  if (isError) return <ErrorState onRetry={retry} />;
  const empty = isLoading ? undefined : emptyKind(shown.length, items.length, source, search);
  const saved = countSaved(items, user?.id);
  const summary = saved > 0 ? t("collections.summarySaved", { count: items.length, saved }) : t("collections.summary", { count: items.length });

  return (
    <Content pageFooter>
      <CollectionsToolbar
        search={search}
        onSearchChange={setSearch}
        source={source}
        onSourceChange={setSource}
        hasHousehold={countHousehold(items, user?.id) > 0}
        isEmpty={empty === "none"}
        selectionHeader={isSelecting && <SelectionHeader selection={selection} stopRef={stopRef} />}
      />
      {!isLoading && empty !== "none" && (
        <div className="flex items-center gap-3">
          <p className="text-muted min-w-0 flex-1 text-xs">{summary}</p>
          {!isSelecting && shown.length > 0 && <SelectButton buttonRef={startRef} label={t("selection:ofCollections.start")} className="-me-2.5" onPress={() => selection.start()} />}
        </div>
      )}
      {/* Before the list, so the keyboard does not have to go through all of it to get there */}
      {isSelecting && <CollectionsBar selection={selection} viewerId={user?.id} reload={reload} />}
      {isLoading ? (
        <CardGridLoading />
      ) : empty ? (
        <EmptyCollections kind={empty} search={search.trim()} onCreate={sheet.open} />
      ) : (
        <div className="long-press-area" {...holdToSelect}>
          <CardGrid>
            {shown.map((collection) => (
              <CollectionCard
                key={collection.id}
                collection={collection}
                viewerId={user?.id}
                check={isSelecting ? { isSelected: selection.isSelected(collection.id), onToggle: selection.toggle } : undefined}
              />
            ))}
          </CardGrid>
        </div>
      )}
      {sheet.isOpen && <NewCollectionSheet onClose={sheet.close} />}
    </Content>
  );
};
