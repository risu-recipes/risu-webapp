import type { RecipeVisibility } from "@risu/shared/recipe";
import type { FC } from "react";
import { Globe, House, Lock } from "lucide-react";
import { useTranslation } from "react-i18next";

interface VisibilityBadgeProps {
  /** A collection's visibility is one of these too */
  visibility: RecipeVisibility;
  /** Icon only, e.g. on recipe cards; the text stays for screen readers. */
  iconOnly?: boolean;
}

const icons = { private: Lock, household: House, public: Globe } as const;

/** Who can see a recipe or collection: a lock, a house or a globe, with its name. */
export const VisibilityBadge: FC<VisibilityBadgeProps> = ({ visibility, iconOnly }) => {
  const { t } = useTranslation("common");
  const Icon = icons[visibility];
  const label = t(`visibility.${visibility}`);
  return (
    <span className="meta-badge" {...(iconOnly && { "role": "img", "aria-label": label })}>
      <Icon aria-hidden />
      {!iconOnly && label}
    </span>
  );
};
