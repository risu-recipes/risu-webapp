import type { FC } from "react";
import type { CollectionsSource } from "../../../utils/collections/collectionList";
import { Button, useOverlayState } from "@heroui/react";
import { Library, Plus, Search } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CardGrid } from "../../../components/cardGrid/cardGrid";
import { CardGridLoading } from "../../../components/cardGrid/cardGridLoading";
import { CollectionCard } from "../../../components/collectionCard/collectionCard";
import { ErrorState } from "../../../components/errorState/errorState";
import { Content } from "../../../components/layouts/content";
import { PageState } from "../../../components/pageState/pageState";
import { useAuth } from "../../../contexts/authContext";
import { useCollections } from "../../../hooks/useCollections";
import { countHousehold, countSaved, filterCollections } from "../../../utils/collections/collectionList";
import { NewCollectionSheet } from "../collectionForm/newCollectionSheet";
import { CollectionsToolbar } from "./collectionsToolbar";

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
      {!isLoading && shown.length === 0 && search.trim() && (
        <PageState icon={Search} title={t("collections.empty.search.title", { search: search.trim() })}>{t("collections.empty.search.description")}</PageState>
      )}
      {!isLoading && shown.length === 0 && !search.trim() && source === "household" && (
        <PageState icon={Library} title={t("collections.empty.household.title")}>{t("collections.empty.household.description")}</PageState>
      )}
      {!isLoading && shown.length === 0 && !search.trim() && source === "saved" && (
        <PageState icon={Library} title={t("collections.empty.saved.title")}>{t("collections.empty.saved.description")}</PageState>
      )}
      {!isLoading && items.length === 0 && source !== "saved" && source !== "household" && (
        <p className="hint text-center">{t("collections.empty.none.description")}</p>
      )}
      {sheet.isOpen && <NewCollectionSheet onClose={sheet.close} />}
    </Content>
  );
};
