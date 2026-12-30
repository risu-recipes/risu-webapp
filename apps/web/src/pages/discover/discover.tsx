import type { FC } from "react";
import { useOverlayState } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Content } from "@/components/layouts/content";
import { useAuth } from "@/contexts/authContext";
import { useCategories } from "@/hooks/useCategories";
import { useCommunities } from "@/hooks/useCommunities";
import { useSources } from "@/hooks/useSources";
import { DiscoverChips } from "./discoverChips";
import { DiscoverCollections } from "./discoverCollections";
import { isDiscoverFiltered, NO_DISCOVER_FILTER } from "./discoverFilter";
import { DiscoverHeader } from "./discoverHeader";
import { DiscoverRecipes } from "./discoverRecipes";
import { DiscoverSearch } from "./discoverSearch";
import { DiscoverSheet } from "./discoverSheet";
import { useDiscoverFilter } from "./useDiscoverFilter";

/** The start page of visitors when public content is on */
export const Discover: FC = () => {
  const { t } = useTranslation("community");
  const { user } = useAuth();
  const categories = useCategories();
  const places = [...useCommunities(), ...useSources().map(({ key, name }) => ({ id: key, name }))];
  const sheet = useOverlayState();
  const { filter, searchText, setSearchText, update } = useDiscoverFilter();
  const isCollections = filter.view === "collections";
  const clear = () => {
    setSearchText("");
    update(NO_DISCOVER_FILTER);
  };

  return (
    <div className="flex flex-1 flex-col">
      <DiscoverHeader isVisitor={user === null} />
      <Content pageFooter>
        <DiscoverSearch
          value={searchText}
          onChange={setSearchText}
          placeholder={t(isCollections ? "discover.searchCollections" : "discover.searchRecipes")}
          isFiltered={isDiscoverFiltered({ ...filter, search: "", category: undefined })}
          onOpenSheet={isCollections ? undefined : sheet.open}
        />
        <DiscoverChips
          view={filter.view}
          category={filter.category}
          categories={categories}
          isSignedIn={user !== null}
          onChange={update}
        />
        {isCollections ? <DiscoverCollections search={filter.search} onClear={clear} /> : <DiscoverRecipes filter={filter} onClear={clear} />}
      </Content>
      <DiscoverSheet isOpen={sheet.isOpen} onOpenChange={sheet.setOpen} filter={filter} places={places} onChange={update} />
    </div>
  );
};
