import type { RecipeVisibility } from "@risu/shared/recipe";
import type { FC } from "react";
import { Globe, House, Lock } from "lucide-react";
import { useTranslation } from "react-i18next";

interface VisibilityBadgeProps {
  visibility: RecipeVisibility;
  /** The text stays for screen readers */
  iconOnly?: boolean;
}

const icons = { private: Lock, household: House, public: Globe } as const;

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
