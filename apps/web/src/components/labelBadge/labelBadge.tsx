import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { labelVisual } from "../../utils/recipeUtils/labelVisual";

interface LabelBadgeProps {
  label: Label;
  /** Icon only, e.g. on recipe cards; the text stays for screen readers. */
  iconOnly?: boolean;
}

/** A label of the admin's list: its icon in its colour, with its text. */
export const LabelBadge: FC<LabelBadgeProps> = ({ label, iconOnly }) => {
  const visual = labelVisual(label.icon);
  return (
    <span className="meta-badge" data-tint={label.color} {...(iconOnly && { "role": "img", "aria-label": label.text })}>
      <visual.icon aria-hidden />
      {!iconOnly && label.text}
    </span>
  );
};
