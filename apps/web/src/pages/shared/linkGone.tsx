import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { Link2Off } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageState } from "@/components/states/pageState/pageState";

/** A share link that was revoked, has expired or never existed; the server does not tell which. */
export const LinkGone: FC = () => {
  const { t } = useTranslation("sharing");
  return (
    <PageState
      icon={Link2Off}
      title={t("gone.title")}
      actions={(
        <Link to="/" className={buttonVariants({ variant: "primary" })}>
          {t("gone.open")}
        </Link>
      )}
    >
      {t("gone.text")}
    </PageState>
  );
};
