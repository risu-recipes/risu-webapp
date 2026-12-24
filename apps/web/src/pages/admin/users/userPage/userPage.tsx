import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { SearchX } from "lucide-react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { getUser } from "../../../../api/admin";
import { isApiRequestError } from "../../../../api/client";
import { PageState } from "../../../../components/pageState/pageState";
import { SectionError } from "../../../../components/sectionError/sectionError";
import { SubPage } from "../../../../components/subPage/subPage";
import { useAuth } from "../../../../contexts/authContext";
import { useAsync } from "../../../../hooks/useAsync";
import { useBack } from "../../../../hooks/useBack";
import { useInstance } from "../../../../hooks/useInstance";
import { UserDetails } from "./userDetails";
import { UserLoading } from "./userLoading";

const LIST_PATH = "/admin/users";

/** `/admin/users/:id`: everything an admin can do to one user. */
export const UserPage: FC = () => {
  const { t } = useTranslation("admin");
  const { id = "" } = useParams();
  const { user: me } = useAuth();
  const { instance } = useInstance();
  // Back to the list entry the admin came from, so its search and page stay and no second list entry piles up
  const back = useBack(LIST_PATH);
  const [version, setVersion] = useState(0);
  const load = useCallback(() => getUser(id), [id]);
  const { data: user, error, retry } = useAsync(load, version);

  if (error) {
    return (
      <SubPage title={t("userPage.pageTitle")} backTo={LIST_PATH}>
        {isApiRequestError(error) && error.status === 404 ? (
          <PageState
            icon={SearchX}
            title={t("userPage.notFoundTitle")}
            actions={<Link to={LIST_PATH} className={buttonVariants({ variant: "primary" })}>{t("userPage.backToList")}</Link>}
          >
            {t("userPage.notFoundText")}
          </PageState>
        ) : (
          <SectionError onRetry={retry} />
        )}
      </SubPage>
    );
  }

  return (
    <SubPage title={t("userPage.pageTitle")} backTo={LIST_PATH}>
      {!user ? (
        <UserLoading />
      ) : (
        <UserDetails
          // A fresh page for another user: no typed reason or reset link of the one before
          key={user.id}
          user={user}
          isSelf={user.id === me?.id}
          canResetPassword={instance?.passwordLogin !== false}
          emailEnabled={instance?.emailEnabled === true}
          onChanged={() => setVersion((count) => count + 1)}
          onDeleted={back}
        />
      )}
    </SubPage>
  );
};
