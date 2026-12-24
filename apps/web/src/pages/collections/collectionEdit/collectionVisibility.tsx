import type { CollectionVisibility as Visibility } from "@risu/shared/collection";
import type { FC } from "react";
import { collectionVisibilities } from "@risu/shared/collection";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";

interface CollectionVisibilityProps {
  value: Visibility;
  isDisabled: boolean;
  onChange: (visibility: Visibility) => void;
}

/** Owner's choice of who can see a collection: only them, their household or everyone. */
export const CollectionVisibility: FC<CollectionVisibilityProps> = ({ value, isDisabled, onChange }) => {
  const { t } = useTranslation(["community", "common"]);
  return (
    <div className="flex flex-col gap-2">
      <p className="section-label">{t("community:collection.visibility")}</p>
      <SegmentedControl
        label={t("community:collection.visibility")}
        options={collectionVisibilities.map((id) => ({ id, label: t(`common:visibility.${id}`) }))}
        value={value}
        isDisabled={isDisabled}
        onChange={onChange}
      />
      <p className="hint">{t(`community:collection.visibilityHint.${value}`)}</p>
    </div>
  );
};
