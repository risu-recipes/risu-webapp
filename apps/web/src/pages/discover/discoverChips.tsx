import type { FC } from "react";
import type { RecipeCategory } from "@/models/recipe";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { CollectionsChip } from "@/components/lists/listLinks/collectionsChip";
import { CookLink } from "@/components/lists/listLinks/cookLink";
import { categoryOption } from "@/utils/recipeUtils/categoryOption";

const ALL = "all";

interface DiscoverChipsProps {
  view: "recipes" | "collections";
  category: string | undefined;
  categories: RecipeCategory[];
  /** "What can I cook?" needs an account */
  isSignedIn: boolean;
  /** One call per press, so view and category change together */
  onChange: (patch: { view: "collections" } | { view: "recipes"; category?: string }) => void;
}

/** First the chips that switch to public collections and open "What can I cook?"; the others pick a category of public recipes. */
export const DiscoverChips: FC<DiscoverChipsProps> = ({ view, category, categories, isSignedIn, onChange }) => {
  const { t } = useTranslation("community");
  const isCollections = view === "collections";
  return (
    <ChipGroup
      selectionMode="single"
      layout="scroll"
      isLabelHidden
      label={t("discover.categories")}
      leading={(
        <>
          <CollectionsChip isSelected={isCollections} label={t("discover.collectionsChip")} onToggle={() => onChange({ view: isCollections ? "recipes" : "collections" })} />
          {isSignedIn && <CookLink from="everyone" />}
        </>
      )}
      options={[
        { id: ALL, label: t("discover.all") },
        ...(isCollections ? [] : categories.map(categoryOption)),
      ]}
      value={isCollections ? "" : (category ?? ALL)}
      onChange={(id) => onChange({ view: "recipes", category: id === ALL ? undefined : id })}
    />
  );
};
