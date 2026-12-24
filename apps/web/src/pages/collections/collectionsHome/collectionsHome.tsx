import type { FC } from "react";
import type { CollectionsSource } from "@/utils/collections/collectionList";
import { Button, useOverlayState } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CollectionCard } from "@/components/collection/collectionCard/collectionCard";
import { Content } from "@/components/layouts/content";
import { CardGrid } from "@/components/lists/cardGrid/cardGrid";
import { CardGridLoading } from "@/components/lists/cardGrid/cardGridLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAuth } from "@/contexts/authContext";
import { countHousehold, countSaved, emptyKind, filterCollections } from "@/utils/collections/collectionList";
import { NewCollectionSheet } from "../collectionForm/newCollectionSheet";
import { CollectionsToolbar } from "./collectionsToolbar";
import { EmptyCollections } from "./emptyCollections";
import { useCollections } from "./useCollections";

/** The recipe list with its first chip on: my collections and the ones I saved. */
export const CollectionsHome: FC = () => {
  const { t } = useTranslation("community");
  const { user } = useAuth();
  const { items, isLoading, isError, retry } = useCollections();
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<CollectionsSource>("all");
  const sheet = useOverlayState();

  if (isError) return <ErrorState onRetry={retry} />;
  const shown = filterCollections(items, source, user?.id, search);
  const empty = isLoading ? undefined : emptyKind(shown.length, items.length, source, search);
  const saved = countSaved(items, user?.id);
  const summary = saved > 0 ? t("collections.summarySaved", { count: items.length, saved }) : t("collections.summary", { count: items.length });

  return (
    <Content pageFooter>
      <CollectionsToolbar search={search} onSearchChange={setSearch} source={source} onSourceChange={setSource} hasHousehold={countHousehold(items, user?.id) > 0} />
      {!isLoading && <p className="text-muted text-xs">{summary}</p>}
      {isLoading ? (
        <CardGridLoading />
      ) : (
        <CardGrid>
          {source !== "saved" && source !== "household" && !search.trim() && (
            <Button variant="outline" className="aspect-4/3 h-auto w-full flex-col" onPress={sheet.open}>
              <Plus />
              {t("collections.new")}
            </Button>
          )}
          {shown.map((collection) => (
            <CollectionCard key={collection.id} collection={collection} viewerId={user?.id} />
          ))}
        </CardGrid>
      )}
      {empty && <EmptyCollections kind={empty} search={search.trim()} />}
      {sheet.isOpen && <NewCollectionSheet onClose={sheet.close} />}
    </Content>
  );
};
