import type { FC } from "react";
import type { RecipeCategory } from "../../models/recipe";
import { Library } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "../../components/chipGroup/chipGroup";

const ALL = "all";
const COLLECTIONS = "collections";

interface DiscoverChipsProps {
  view: "recipes" | "collections";
  category: string | undefined;
  categories: RecipeCategory[];
  /** One call per press, so view and category change together */
  onChange: (patch: { view: "collections" } | { view: "recipes"; category: string | undefined }) => void;
}

/** The first chip switches to public collections; the others pick a category of public recipes. */
export const DiscoverChips: FC<DiscoverChipsProps> = ({ view, category, categories, onChange }) => {
  const { t } = useTranslation("community");
  const selected = view === "collections" ? COLLECTIONS : (category ?? ALL);
  return (
    <ChipGroup
      selectionMode="single"
      layout="scroll"
      isLabelHidden
      label={t("discover.categories")}
      options={[
        { id: COLLECTIONS, label: t("discover.collectionsChip"), icon: <Library />, isIconOnly: true },
        { id: ALL, label: t("discover.all") },
        ...(view === "recipes" ? categories.map((item) => ({ id: item.id, label: item.name })) : []),
      ]}
      value={selected}
      onChange={(id) => {
        if (id === COLLECTIONS) onChange({ view: "collections" });
        else onChange({ view: "recipes", category: id === ALL ? undefined : id });
      }}
    />
  );
};
