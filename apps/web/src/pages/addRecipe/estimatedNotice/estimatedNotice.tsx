import type { AiEstimate } from "@risu/shared/ai";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Notice } from "@/components/states/notice/notice";
import { andList } from "@/utils/lists";

export const EstimatedNotice: FC<{ estimated: AiEstimate[] }> = ({ estimated }) => {
  const { t } = useTranslation("ai");
  return <Notice status="warning">{t("import.estimated", { names: andList(estimated.map((what) => t(`import.estimates.${what}`))) })}</Notice>;
};
