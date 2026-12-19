import type { FC } from "react";
import { Card, Skeleton } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { placeholderIds } from "./placeholderIds";

const Bar: FC<{ height: "h-6" | "h-5" | "h-4"; bar: "h-4" | "h-3" | "h-2.5"; width: string }> = ({ height, bar, width }) => (
  <div className={`flex items-center ${height}`}>
    <Skeleton className={`${bar} rounded-control ${width}`} />
  </div>
);

/** A title with a number field at its end, and a hint of two lines (plan ahead). */
const Stepper: FC = () => (
  <>
    <div className="flex h-9 items-center justify-between gap-3">
      <Skeleton className="h-4 w-1/3 rounded-control" />
      <Skeleton className="h-9 w-36 rounded-control" />
    </div>
    <div>
      <Bar height="h-5" bar="h-3" width="w-full" />
      <Bar height="h-5" bar="h-3" width="w-1/2" />
    </div>
  </>
);

/** A switch row: label with the switch at its end, and a description of four small lines (show past days). */
const Switch: FC = () => (
  <div className="flex flex-col gap-1">
    <div className="flex h-5 items-center justify-between gap-3">
      <Skeleton className="h-3.5 w-1/3 rounded-control" />
      <Skeleton className="h-5 w-8 rounded-full" />
    </div>
    <div>
      {placeholderIds(4).map((id, index) => (
        <Bar key={id} height="h-4" bar="h-2.5" width={index === 3 ? "w-1/3" : "w-full"} />
      ))}
    </div>
  </div>
);

/** A title with an icon, a hint of three lines and a button (the calendar feed). */
const Action: FC = () => (
  <>
    <Bar height="h-6" bar="h-4" width="w-1/2" />
    <div>
      <Bar height="h-5" bar="h-3" width="w-full" />
      <Bar height="h-5" bar="h-3" width="w-full" />
      <Bar height="h-5" bar="h-3" width="w-1/3" />
    </div>
    <Skeleton className="h-10 w-28 rounded-control" />
  </>
);

/** A title and a hint of three lines (the time zone). */
const Text: FC = () => (
  <>
    <Bar height="h-6" bar="h-4" width="w-1/4" />
    <div>
      <Bar height="h-5" bar="h-3" width="w-full" />
      <Bar height="h-5" bar="h-3" width="w-full" />
      <Bar height="h-5" bar="h-3" width="w-1/3" />
    </div>
  </>
);

const CONTENT = { stepper: Stepper, switch: Switch, text: Text, action: Action } as const;

interface SettingCardLoadingProps {
  /** The kind of setting: a number field, a switch, plain text or an action button */
  variant: keyof typeof CONTENT;
}

/** Placeholder for one card of a single setting (the meal plan settings), in the shape of the card that replaces it. */
export const SettingCardLoading: FC<SettingCardLoadingProps> = ({ variant }) => {
  const { t } = useTranslation();
  const Content = CONTENT[variant];
  return (
    <div role="status" aria-label={t("loading")}>
      <Card>
        <Content />
      </Card>
    </div>
  );
};
