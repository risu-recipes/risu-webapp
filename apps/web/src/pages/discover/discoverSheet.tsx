import type { CommunityName } from "@risu/shared/community";
import type { FC } from "react";
import type { DiscoverFilter, DiscoverSort } from "./discoverFilter";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { RecipeFactChips } from "@/components/recipe/recipeFactChips/recipeFactChips";
import { LANGUAGES } from "@/i18n/languages";
import { effectiveSort, sortOptions } from "./discoverFilter";

const ANY = "any";
const EVERYWHERE = "everywhere";

interface DiscoverSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  filter: DiscoverFilter;
  /** The ones this server is in; without any there is nothing to choose where recipes come from */
  communities: CommunityName[];
  onChange: (patch: Partial<DiscoverFilter>) => void;
}

/** Sort, total time, difficulty and language of the public recipes, and which servers they come from. */
export const DiscoverSheet: FC<DiscoverSheetProps> = ({ isOpen, onOpenChange, filter, communities, onChange }) => {
  const { t } = useTranslation(["community", "communities"]);
  const sorts = sortOptions(filter.search.trim() !== "").map((id) => ({ id, label: t(`discover.sort.${id}`) }));
  const languages = [{ id: ANY, label: t("discover.sheet.anyLanguage") }, ...Object.entries(LANGUAGES).map(([id, label]) => ({ id, label }))];

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t("discover.sheet.title")}
      headerEnd={<Button variant="ghost" onPress={() => onChange({ sort: undefined, time: "any", difficulty: "any", language: undefined, from: undefined })}>{t("discover.sheet.reset")}</Button>}
    >
      <ResponsiveDialog.Body className="flex flex-col gap-5">
        {/* Chips that wrap, not one joined bar: with a search there are four, too wide for a phone in German */}
        <ChipGroup
          heading="section"
          selectionMode="single"
          label={t("discover.sheet.sortBy")}
          options={sorts}
          value={effectiveSort(filter)}
          onChange={(id) => onChange({ sort: id as DiscoverSort })}
        />
        <RecipeFactChips value={filter} onChange={onChange} />
        <ChipGroup
          heading="section"
          selectionMode="single"
          label={t("discover.sheet.language")}
          options={languages}
          value={filter.language ?? ANY}
          onChange={(id) => onChange({ language: id === ANY ? undefined : id })}
        />
        {communities.length > 0 && (
          <ChipGroup
            heading="section"
            selectionMode="single"
            label={t("communities:from.label")}
            options={[
              { id: EVERYWHERE, label: t("communities:from.everywhere") },
              { id: "here", label: t("communities:from.here") },
              ...communities.map(({ id, name }) => ({ id, label: name, chipProps: { className: "h-auto min-h-10 max-w-full py-1.5 whitespace-normal break-words md:min-h-9" } })),
            ]}
            value={filter.from ?? EVERYWHERE}
            onChange={(id) => onChange({ from: id === EVERYWHERE ? undefined : id })}
          />
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button fullWidth variant="primary" onPress={() => onOpenChange(false)}>
          {t("discover.sheet.show")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
