import type { FoodContent } from "@risu/shared/foods/contents";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ContentChips } from "@/components/fields/contentChips/contentChips";

interface ContentsSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  value: FoodContent[];
  onChange: (contents: FoodContent[]) => void;
}

export const ContentsSheet: FC<ContentsSheetProps> = ({ isOpen, onOpenChange, value, onChange }) => {
  const { t } = useTranslation(["settings", "common"]);
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("diet.avoids")}>
      <ResponsiveDialog.Body className="flex flex-col gap-5">
        <ContentChips value={value} onChange={onChange} />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button fullWidth variant="primary" onPress={() => onOpenChange(false)}>
          {t("common:actions.done")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
