import type { FC, ReactNode } from "react";
import type { AccessChoice } from "./useAccessChoice";
import { accessAreas } from "@risu/shared/mcpAccess";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../contexts/authContext";
import { AccessEndsSelect } from "./accessEndsSelect";
import { AccessPicker } from "./accessPicker";

interface AccessFieldsProps {
  choice: AccessChoice;
  /** Heading over the areas */
  label?: ReactNode;
  isDisabled?: boolean;
}

/**
 * The areas with Off / Read / Read and write, the admin area in its own section for admins, and when access ends.
 * The same fields on the consent page, for a connected AI in the settings, and for API keys.
 */
export const AccessFields: FC<AccessFieldsProps> = ({ choice, label, isDisabled }) => {
  const { t } = useTranslation("integrations");
  const { isAdmin } = useAuth();
  const ends = choice.ends;
  return (
    <>
      <section className="flex flex-col gap-2">
        {label && <h2 className="section-label px-1">{label}</h2>}
        <AccessPicker areas={accessAreas} access={choice.access} onChange={choice.setAccess} isDisabled={isDisabled} />
      </section>
      {isAdmin && (
        <section className="flex flex-col gap-2">
          <h2 className="section-label px-1">{t("access.adminLabel")}</h2>
          <AccessPicker areas={["admin"]} access={choice.access} onChange={choice.setAccess} isDisabled={isDisabled} />
          <p className="hint px-1">{t("access.adminOnly")}</p>
        </section>
      )}
      <AccessEndsSelect
        value={ends}
        onChange={choice.setEnds}
        currentEnd={choice.currentEnd}
        error={choice.adminNeedsEnd ? t("access.adminNeedsEnd") : undefined}
        isDisabled={isDisabled}
      />
      {choice.isEmpty && <p className="hint px-1">{t("access.nothingAllowed")}</p>}
    </>
  );
};
