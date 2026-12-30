import type { FoodContent } from "@risu/shared/foods/contents";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { allergenContents, animalContents, sortContents, strictestDiet } from "@risu/shared/foods/contents";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";

const NONE = "none";

interface ContainsSheetProps {
  /** Unset for a food without a name yet */
  foodName?: string;
  /** Null is not checked yet */
  contents: FoodContent[] | null;
  /** Null when nothing is chosen, not even "None of these" */
  onDone: (contents: FoodContent[] | null) => void;
  onClose: () => void;
}

export const ContainsSheet: FC<ContainsSheetProps> = ({ foodName, contents, onDone, onClose }) => {
  const { t } = useTranslation(["foods", "common"]);
  const [draft, setDraft] = useState(contents);

  const choose = (group: readonly FoodContent[], ids: string[]) => {
    const others = (draft ?? []).filter((content) => !group.includes(content));
    const next = sortContents([...others, ...group.filter((content) => ids.includes(content))]);
    setDraft(next.length > 0 ? next : null);
  };

  const chips = (label: string, group: readonly FoodContent[]) => (
    <ChipGroup
      label={label}
      heading="section"
      value={draft ?? []}
      onChange={(ids) => choose(group, ids)}
      options={group.map((id) => ({ id, label: t(`common:foodContents.${id}`) }))}
    />
  );

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={foodName ? t("edit.contains.sheetTitle", { name: foodName }) : t("edit.contains.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-5">
        {chips(t("edit.contains.allergens"), allergenContents)}
        {chips(t("edit.contains.animals"), animalContents)}
        <ChipGroup
          label={t("edit.contains.or")}
          heading="section"
          selectionMode="single"
          allowEmpty
          value={draft?.length === 0 ? NONE : ""}
          onChange={(id) => setDraft(id === NONE ? [] : null)}
          options={[{ id: NONE, label: t("edit.contains.noneOfThese") }]}
        />
        <p className="hint" aria-live="polite">{draft ? t(`edit.contains.fits.${strictestDiet(draft) ?? "none"}`) : t("edit.contains.chooseHint")}</p>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button
          fullWidth
          variant="primary"
          onPress={() => {
            onDone(draft);
            onClose();
          }}
        >
          {t("edit.contains.done")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
