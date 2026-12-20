import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface LoadMoreProps {
  hasMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
}

/** The button under a list read page by page (see `usePagedList`); nothing once everything is shown */
export const LoadMore: FC<LoadMoreProps> = ({ hasMore, isLoading, onLoadMore }) => {
  const { t } = useTranslation("common");
  if (!hasMore) return null;
  return (
    <Button variant="secondary" className="self-center" isPending={isLoading} onPress={onLoadMore}>
      {t("loadMore")}
    </Button>
  );
};
