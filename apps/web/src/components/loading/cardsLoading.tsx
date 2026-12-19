import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const WIDTHS = ["w-3/5", "w-1/2", "w-2/3", "w-2/5"];

/** One line of text: a box as high as the real line, with a bar that is a little lower than the letters. */
const Line: FC<{ height?: "h-6" | "h-5"; bar?: "h-4" | "h-3"; width: string }> = ({ height = "h-5", bar = "h-3", width }) => (
  <div className={`flex items-center ${height}`}>
    <Skeleton className={`${bar} rounded-control ${width}`} />
  </div>
);

const Chips: FC = () => (
  <div className="flex gap-1.5">
    <Skeleton className="h-5 w-16 rounded-full" />
    <Skeleton className="h-5 w-20 rounded-full" />
  </div>
);

/** A webhook: its address on two lines, its events as chips and its last delivery. */
const WebhookCard: FC<{ index: number }> = ({ index }) => (
  <Card>
    <div className="flex flex-col gap-2">
      <div>
        <Line height="h-6" bar="h-4" width="w-full" />
        <Line height="h-6" bar="h-4" width={WIDTHS[index % WIDTHS.length]!} />
      </div>
      <Chips />
      <Line width="w-1/3" />
    </div>
  </Card>
);

/** A meal plan rule: name with its days, filters as chips and how many recipes match. */
const RuleCard: FC<{ index: number }> = ({ index }) => (
  <Card>
    <div>
      <Line height="h-6" bar="h-4" width={WIDTHS[index % WIDTHS.length]!} />
      <Line width="w-1/2" />
    </div>
    <Chips />
    <Line width="w-1/4" />
  </Card>
);

const SHAPES = {
  webhook: { Item: WebhookCard, gap: "gap-2" },
  rule: { Item: RuleCard, gap: "gap-3" },
} as const;

interface CardsLoadingProps {
  /** The kind of card: the webhooks list or the meal plan rules */
  variant: keyof typeof SHAPES;
  /** How many placeholder cards */
  count?: number;
}

/** Placeholder cards, one per entry, for lists whose entries are cards of their own and not rows of a list card. */
export const CardsLoading: FC<CardsLoadingProps> = ({ variant, count = 3 }) => {
  const { t } = useTranslation();
  const { Item, gap } = SHAPES[variant];
  return (
    <div role="status" aria-label={t("loading")} className={`flex flex-col ${gap}`}>
      {placeholderIds(count).map((id, index) => (
        <Item key={id} index={index} />
      ))}
    </div>
  );
};
