import type { FC } from "react";
import { Description, Label, Switch } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface CollectionVisibilityProps {
  isPublic: boolean;
  isDisabled: boolean;
  onChange: (isPublic: boolean) => void;
}

/** Owner's switch that makes a collection public. */
export const CollectionVisibility: FC<CollectionVisibilityProps> = ({ isPublic, isDisabled, onChange }) => {
  const { t } = useTranslation("community");
  return (
    <div className="border-border bg-surface rounded-card border p-4">
      <Switch className="switch--row" isSelected={isPublic} isDisabled={isDisabled} onChange={onChange}>
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          <Label>{t("collection.publicTitle")}</Label>
        </Switch.Content>
        <Description>{t("collection.publicText")}</Description>
      </Switch>
    </div>
  );
};
