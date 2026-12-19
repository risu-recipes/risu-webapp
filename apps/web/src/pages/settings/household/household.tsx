import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../components/errorState/errorState";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useAuth } from "../../../contexts/authContext";
import { HouseholdNone } from "./householdNone";
import { HouseholdView } from "./householdView";
import { useHousehold } from "./useHousehold";

/** `/settings/household`: start a household or answer an invitation; or, in one, see its members and manage it. */
export const HouseholdPage: FC = () => {
  const { t } = useTranslation("household");
  const { user } = useAuth();
  const { household, error, retry, reload } = useHousehold();

  if (error) return <ErrorState onRetry={retry} />;
  if (!user) return null;

  return (
    <SubPage title={t("title")} backTo="/settings">
      {household === undefined ? (
        <RowsLoading padding="dense" lead="avatar" trailing="chip" />
      ) : household === null ? (
        <HouseholdNone onChanged={reload} />
      ) : (
        <HouseholdView household={household} viewerId={user.id} onChanged={reload} />
      )}
    </SubPage>
  );
};
