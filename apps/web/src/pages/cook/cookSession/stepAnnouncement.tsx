import type { FC } from "react";
import { useState } from "react";

/**
 * Tells a screen reader which step is shown now: the focus stays on "Next step", so nothing else would. Nothing is said
 * before the first change, as arriving on the page is announced already.
 */
export const StepAnnouncement: FC<{ text: string }> = ({ text }) => {
  const [first] = useState(text);
  const [hasChanged, setHasChanged] = useState(false);
  if (!hasChanged && text !== first) setHasChanged(true);
  return <p role="status" className="sr-only">{hasChanged && text}</p>;
};
