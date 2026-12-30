import type { UnsuitableFor } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Notice } from "@/components/states/notice/notice";
import { contentsInText } from "@/utils/foods/contentText";

export const UnsuitableNotice: FC<{ people: UnsuitableFor[] }> = ({ people }) => {
  const { t } = useTranslation("mealPlan");
  return people.length > 0 && (
    <Notice status="danger" title={t("entry.unsuitable")}>
      {people.map(({ userId, displayName, contents }) => (
        <span key={userId} className="text-foreground block">{t("entry.unsuitableFor", { name: displayName, contents: contentsInText(contents) })}</span>
      ))}
    </Notice>
  );
};
