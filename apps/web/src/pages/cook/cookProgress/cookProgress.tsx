import type { FC } from "react";
import { Fragment } from "react";

interface CookProgressProps {
  stepCount: number;
  /** Flat indexes where a later group of steps begins: a small dot goes there. */
  groupStarts: Set<number>;
  isFilled: (index: number) => boolean;
  /** Steps with a timer get a dot above their segment */
  hasTimer?: (index: number) => boolean;
}

/** One bar segment per step, with a dot between step groups and above steps with a timer. */
export const CookProgress: FC<CookProgressProps> = ({ stepCount, groupStarts, isFilled, hasTimer }) => (
  <div className="mt-2.5 flex items-center gap-1" aria-hidden="true">
    {Array.from({ length: stepCount }, (_, index) => (
      <Fragment key={index}>
        {groupStarts.has(index) && <span className="cook-progress__group-gap" />}
        <span className={`relative h-1 flex-1 rounded-full ${isFilled(index) ? "bg-accent" : "bg-border"}`}>
          {hasTimer?.(index) && <span className="cook-progress__timer-dot" data-testid="timer-dot" />}
        </span>
      </Fragment>
    ))}
  </div>
);
