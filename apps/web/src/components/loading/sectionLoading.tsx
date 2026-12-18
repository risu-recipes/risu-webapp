import type { FC } from "react";
import { Spinner } from "@heroui/react";
import { useTranslation } from "react-i18next";

/** Takes the place of a card, list or sheet body while it loads: a centred spinner, shown after a short delay. */
export const SectionLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div className="section-loading loading-delay">
      <Spinner aria-label={t("loading")} />
    </div>
  );
};
