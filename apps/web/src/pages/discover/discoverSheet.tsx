import type { FC } from "react";
import type { DiscoverFilter, DiscoverSort } from "./discoverFilter";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { LANGUAGES } from "@/i18n/languages";
import { effectiveSort, sortOptions } from "./discoverFilter";

const ANY = "any";

interface DiscoverSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  filter: DiscoverFilter;
  onChange: (patch: Partial<DiscoverFilter>) => void;
}

/** Sort and language of the public recipes. */
export const DiscoverSheet: FC<DiscoverSheetProps> = ({ isOpen, onOpenChange, filter, onChange }) => {
  const { t } = useTranslation("community");
  const sorts = sortOptions(filter.search.trim() !== "").map((id) => ({ id, label: t(`discover.sort.${id}`) }));
  const languages = [{ id: ANY, label: t("discover.sheet.anyLanguage") }, ...Object.entries(LANGUAGES).map(([id, label]) => ({ id, label }))];

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t("discover.sheet.title")}
      headerEnd={<Button variant="ghost" onPress={() => onChange({ sort: undefined, language: undefined })}>{t("discover.sheet.reset")}</Button>}
    >
      <ResponsiveDialog.Body className="flex flex-col gap-5">
        <ChipGroup
          heading="section"
          selectionMode="single"
          layout="segmented"
          label={t("discover.sheet.sortBy")}
          options={sorts}
          value={effectiveSort(filter)}
          onChange={(id) => onChange({ sort: id as DiscoverSort })}
        />
        <ChipGroup
          heading="section"
          selectionMode="single"
          label={t("discover.sheet.language")}
          options={languages}
          value={filter.language ?? ANY}
          onChange={(id) => onChange({ language: id === ANY ? undefined : id })}
        />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button fullWidth variant="primary" onPress={() => onOpenChange(false)}>
          {t("discover.sheet.show")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
