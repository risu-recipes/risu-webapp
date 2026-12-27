import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { labelVisual } from "@/utils/recipeUtils/labelVisual";

interface LabelBadgeProps {
  label: Label;
  /** The text stays for screen readers */
  iconOnly?: boolean;
}

export const LabelBadge: FC<LabelBadgeProps> = ({ label, iconOnly }) => {
  const visual = labelVisual(label.icon);
  return (
    <span className="meta-badge" data-tint={label.color} {...(iconOnly && { "role": "img", "aria-label": label.text })}>
      <visual.icon aria-hidden />
      {!iconOnly && label.text}
    </span>
  );
};
