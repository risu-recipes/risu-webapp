import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface PagerProps {
  /** 1-based */
  page: number;
  pages: number;
  onPage: (page: number) => void;
}

/** Previous and next under a paged list, with where we are; nothing when everything fits on one page. */
export const Pager: FC<PagerProps> = ({ page, pages, onPage }) => {
  const { t } = useTranslation();
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="secondary" isDisabled={page <= 1} onPress={() => onPage(page - 1)}>
        {t("pager.previous")}
      </Button>
      <span className="hint">{t("pager.page", { page, pages })}</span>
      <Button variant="secondary" isDisabled={page >= pages} onPress={() => onPage(page + 1)}>
        {t("pager.next")}
      </Button>
    </div>
  );
};
