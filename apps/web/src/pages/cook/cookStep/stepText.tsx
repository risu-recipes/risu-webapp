import type { EffectiveTimer } from "@risu/shared/stepTimer";
import type { FC } from "react";
import { splitAtTimes } from "../../../utils/cookTimers/timerText";

/** A step's text with the times it offers timers for underlined; a step's own time is not in the text, so nothing is */
export const StepText: FC<{ text: string; timers: EffectiveTimer[] }> = ({ text, timers }) => (
  <>
    {splitAtTimes(text, timers.filter((timer) => timer.source === "text")).map((piece, index) =>
      // The pieces never move, so their place is their key
      // eslint-disable-next-line react/no-array-index-key
      piece.isTime ? <span key={index} className="timer-mention">{piece.text}</span> : piece.text
    )}
  </>
);
