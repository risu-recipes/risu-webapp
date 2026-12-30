import type { SourcePreview } from "@risu/shared/source";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { recipesLine } from "./utils/sourceSummary";

/** What checking an address found */
export const SourcePreviewCard: FC<{ preview: SourcePreview }> = ({ preview }) => {
  const { t } = useTranslation("sources");
  const { name, hasTimes, hasServings } = preview;
  const included = hasTimes && hasServings ? "timesAndServings" : hasTimes ? "times" : hasServings ? "servings" : null;
  return (
    <Card role="status" className="flex-row gap-3">
      <Check className="text-success size-5 shrink-0" aria-hidden />
      <div className="min-w-0">
        <p className="row-title break-words">{name}</p>
        <p className="hint">{recipesLine(preview)}</p>
        {included && <p className="hint">{t(`add.${included}`)}</p>}
      </div>
    </Card>
  );
};
