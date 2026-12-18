import type { FC } from "react";
import { Button, buttonVariants } from "@heroui/react";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { unsaveCollection } from "../../../api/collections";
import { PageState } from "../../../components/pageState/pageState";
import { useToastAction } from "../../../hooks/useToastAction";

interface CollectionMissingProps {
  id: string;
  /** Whether the viewer saved it: then it can be removed from their saved list */
  isSaved: boolean;
}

/** A collection that is gone or private; a saved one stays in the list until it is removed. */
export const CollectionMissing: FC<CollectionMissingProps> = ({ id, isSaved }) => {
  const { t } = useTranslation("community");
  const navigate = useNavigate();
  const { isPending, run } = useToastAction();
  const remove = async () => {
    if (await run(() => unsaveCollection(id), { failure: t("collection.failed") })) navigate("/?view=collections", { replace: true });
  };
  return (
    <PageState
      icon={Lock}
      title={t("collection.missing.title")}
      actions={isSaved
        ? <Button variant="danger-soft" isPending={isPending} onPress={() => void remove()}>{t("collection.missing.remove")}</Button>
        : <Link to="/" className={buttonVariants({ variant: "primary" })}>{t("collection.missing.back")}</Link>}
    >
      {t("collection.missing.description")}
    </PageState>
  );
};
