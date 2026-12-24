import type { Label, LabelInput } from "@risu/shared/label";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { createLabel, deleteLabel, listLabels, updateLabel } from "@/api/labels";
import { useLive } from "@/contexts/liveContext";
import { refreshLabels } from "@/hooks/useLabels";
import { sortLabels } from "@/utils/recipeUtils/sortLabels";
import { useAdminResource } from "../editable/useAdminResource";

/** The labels, alphabetically, and the admin's changes to them; saving and deleting answer whether it worked */
export function useAdminLabels() {
  const { t, i18n } = useTranslation("labels");
  const { labels: version } = useLive();
  const { data, ...rest } = useAdminResource<Label, LabelInput>({
    load: listLabels,
    liveVersion: version,
    create: createLabel,
    update: updateLabel,
    remove: deleteLabel,
    toasts: { added: t("toast.added"), saved: t("toast.saved"), saveFailed: t("toast.saveFailed"), deleted: t("toast.deleted"), deleteFailed: t("toast.deleteFailed") },
    onChanged: refreshLabels,
  });
  const labels = useMemo(() => sortLabels(data ?? [], i18n.language), [data, i18n.language]);
  return { labels, ...rest };
}
