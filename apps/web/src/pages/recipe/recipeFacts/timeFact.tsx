import type { FC } from "react";
import { Button, Popover } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";

interface TimeFactProps {
  total: string;
  /** Unset when the recipe does not say */
  prep?: string;
  cook?: string;
}

/** The recipe's total time, with a chevron like the cooked count; tapping it says how much of it is preparing and how much is cooking. */
export const TimeFact: FC<TimeFactProps> = ({ total, prep, cook }) => {
  const { t } = useTranslation("recipe");
  const parts = [
    { label: t("stats.prep"), value: prep },
    { label: t("stats.cook"), value: cook },
  ].filter(({ value }) => value !== undefined);
  return (
    <span>
      <Popover>
        <Button variant="ghost" className="text-muted font-normal">
          {total}
          <ChevronRight />
        </Button>
        <Popover.Content placement="bottom start">
          <Popover.Dialog aria-label={t("stats.time")}>
            <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-sm">
              {parts.map(({ label, value }) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-end font-bold">{value}</dd>
                </div>
              ))}
            </dl>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
    </span>
  );
};
