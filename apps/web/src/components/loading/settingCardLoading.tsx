import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { TextLine } from "./textLine";

/** Placeholder for the card of a single setting: a title, a hint of three lines and a button (two-factor). */
export const SettingCardLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("loading")}>
      <Card>
        <TextLine height="h-6" bar="h-4" width="w-1/2" />
        <div>
          <TextLine width="w-full" />
          <TextLine width="w-full" />
          <TextLine width="w-1/3" />
        </div>
        <Skeleton className="h-10 w-28 rounded-control" />
      </Card>
    </div>
  );
};
