import type { FC } from "react";
import { useState } from "react";

/** The focus stays on "Next step", so nothing else announces the step; silent until the first change */
export const StepAnnouncement: FC<{ text: string }> = ({ text }) => {
  const [first] = useState(text);
  const [hasChanged, setHasChanged] = useState(false);
  if (!hasChanged && text !== first) setHasChanged(true);
  return <p role="status" className="sr-only">{hasChanged && text}</p>;
};
