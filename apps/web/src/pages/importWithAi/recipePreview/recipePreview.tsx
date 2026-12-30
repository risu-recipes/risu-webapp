import type { FC } from "react";
import type { Imported } from "../useImportedRecipe";
import type { ChatOrigin } from "@/utils/aiChat/aiChat";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { LeaveDialog } from "@/components/dialogs/discardDialog/leaveDialog";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { Content } from "@/components/layouts/content";
import { PageHeader } from "@/components/navigation/pageHeader/pageHeader";
import { Notice } from "@/components/states/notice/notice";
import { useFormGuard } from "@/hooks/useFormGuard";
import { useViewArrival } from "@/hooks/useViewArrival";
import { andList } from "@/utils/lists";
import { pictureSrc } from "@/utils/photos/photoEditor";
import { PreviewContent } from "./previewContent";
import { useSavePreview } from "./useSavePreview";

interface RecipePreviewProps extends Imported {
  chat?: ChatOrigin;
  onEdit: () => void;
}

export const RecipePreview: FC<RecipePreviewProps> = ({ recipe, cover, estimated, chat, onEdit }) => {
  const { t } = useTranslation("ai");
  const guard = useFormGuard(!chat);
  const { photo, isSaving, save } = useSavePreview({ recipe, cover, chat, guard, onProblem: onEdit });
  const src = pictureSrc(null, photo.photoChange);
  useViewArrival(recipe.title);

  return (
    <>
      <PageHeader />
      <Content narrow className="gap-5">
        {src && <img src={src} alt="" className="rounded-card h-44 w-full object-cover" />}
        <PreviewContent recipe={recipe}>
          {estimated.length > 0 && <Notice status="warning">{t("preview.estimated", { names: andList(estimated.map((what) => t(`preview.estimates.${what}`))) })}</Notice>}
        </PreviewContent>
      </Content>
      <ActionFooter>
        <Button variant="secondary" className="flex-1" isDisabled={isSaving} onPress={onEdit}>{t("preview.edit")}</Button>
        <Button variant="primary" className="flex-1" isPending={isSaving} isDisabled={photo.isCompressing} onPress={() => void save()}>{t("preview.save")}</Button>
      </ActionFooter>
      <LeaveDialog guard={guard} />
    </>
  );
};
