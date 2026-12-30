import type { FC } from "react";
import type { useCommunityCopy } from "@/hooks/useCommunityCopy";
import { Card, ListBox } from "@heroui/react";
import { BookCheck, BookCopy, Flag, Printer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { requestPrint } from "../recipe/print/printRequest";

interface CommunityRecipeActionsProps {
  title: string;
  copy: ReturnType<typeof useCommunityCopy>;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** Missing for a recipe source: nobody there would get a report */
  onReport: (() => void) | undefined;
}

/** Everything else (planning, collections, shopping list) needs an own copy */
export const CommunityRecipeActions: FC<CommunityRecipeActionsProps> = ({ title, copy, isOpen, onOpenChange, onReport }) => {
  const { t } = useTranslation(["communities", "recipe"]);
  const then = (action: () => void) => () => {
    onOpenChange(false);
    action();
  };
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={title} isTitleHidden>
      <ResponsiveDialog.Body className="flex flex-col gap-5 pt-2">
        <Card className="list-card">
          <ListBox aria-label={t("recipe.more")}>
            {copy.hasCopy && <SettingsRow id="open-copy" icon={<BookCheck />} title={t("copy.openButton")} onPress={then(copy.open)} />}
            <SettingsRow id="copy" icon={<BookCopy />} title={t(copy.hasCopy ? "copy.again" : "copy.button")} description={t("copy.hint")} hideChevron isDisabled={copy.isPending} onPress={then(() => void copy.save())} />
            <SettingsRow id="print" icon={<Printer />} title={t("recipe:print.menuRow")} hideChevron onPress={then(requestPrint)} />
          </ListBox>
        </Card>
        {onReport && (
          <Card className="list-card">
            <ListBox aria-label={t("recipe.report")}>
              <SettingsRow id="report" variant="danger" icon={<Flag />} title={t("recipe.report")} onPress={then(onReport)} />
            </ListBox>
          </Card>
        )}
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
