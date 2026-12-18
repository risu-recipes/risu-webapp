import type { FC } from "react";
import type { RecipeCategory } from "../../models/recipe";
import { ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { Library } from "lucide-react";
import { useTranslation } from "react-i18next";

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
    <div className="-mx-5 overflow-x-auto px-5 pb-1">
      <ToggleButtonGroup
        isDetached
        aria-label={t("discover.categories")}
        selectionMode="single"
        disallowEmptySelection
        className="w-max"
        selectedKeys={[selected]}
        onSelectionChange={(keys) => {
          const [id] = [...keys].map(String);
          if (id === COLLECTIONS) onChange({ view: "collections" });
          else if (id !== undefined) onChange({ view: "recipes", category: id === ALL ? undefined : id });
        }}
      >
        <ToggleButton id={COLLECTIONS} isIconOnly aria-label={t("discover.collectionsChip")}>
          <Library />
        </ToggleButton>
        <ToggleButton id={ALL}>{t("discover.all")}</ToggleButton>
        {view === "recipes" && categories.map((item) => <ToggleButton key={item.id} id={item.id}>{item.name}</ToggleButton>)}
      </ToggleButtonGroup>
    </div>
  );
};
