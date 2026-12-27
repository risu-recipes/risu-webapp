import type { FC } from "react";
import { Spinner } from "@heroui/react";
import { useTranslation } from "react-i18next";

export const SectionLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div className="section-loading loading-delay">
      <Spinner aria-label={t("loading")} />
    </div>
  );
};
