import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface LoadMoreProps {
  hasMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
}

export const LoadMore: FC<LoadMoreProps> = ({ hasMore, isLoading, onLoadMore }) => {
  const { t } = useTranslation("community");
  if (!hasMore) return null;
  return (
    <Button variant="secondary" className="self-center" isPending={isLoading} onPress={onLoadMore}>
      {t("discover.loadMore")}
    </Button>
  );
};
