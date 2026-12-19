import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

interface FormLoadingProps {
  /** How many placeholder fields (label and input) */
  fields?: number;
  /** Put the fields in a card, as on the settings pages */
  isCard?: boolean;
}

/** Placeholder fields in the shape of a form while its values load. */
export const FormLoading: FC<FormLoadingProps> = ({ fields = 3, isCard = true }) => {
  const { t } = useTranslation();
  const content = placeholderIds(fields).map((id) => (
    <div key={id} className="flex flex-col gap-1.5">
      <Skeleton className="h-4 w-24 rounded-control" />
      <Skeleton className="h-10 w-full rounded-control" />
    </div>
  ));
  return (
    <div role="status" aria-label={t("loading")}>
      {isCard ? <Card>{content}</Card> : <div className="flex flex-col gap-4">{content}</div>}
    </div>
  );
};
