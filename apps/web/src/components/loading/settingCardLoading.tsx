import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";

const Bar: FC<{ height: "h-6" | "h-5"; bar: "h-4" | "h-3"; width: string }> = ({ height, bar, width }) => (
  <div className={`flex items-center ${height}`}>
    <Skeleton className={`${bar} rounded-control ${width}`} />
  </div>
);

/** Placeholder for the card of a single setting: a title, a hint of three lines and a button (two-factor). */
export const SettingCardLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")}>
      <Card>
        <Bar height="h-6" bar="h-4" width="w-1/2" />
        <div>
          <Bar height="h-5" bar="h-3" width="w-full" />
          <Bar height="h-5" bar="h-3" width="w-full" />
          <Bar height="h-5" bar="h-3" width="w-1/3" />
        </div>
        <Skeleton className="h-10 w-28 rounded-control" />
      </Card>
    </div>
  );
};
