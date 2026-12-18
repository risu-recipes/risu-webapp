import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { createCollection } from "../../../api/collections";
import { useToastAction } from "../../../hooks/useToastAction";
import { CollectionFormSheet } from "./collectionFormSheet";

/** Creates a private collection and opens it. */
export const NewCollectionSheet: FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useTranslation("community");
  const navigate = useNavigate();
  const { isPending, run } = useToastAction();

  const create = async (values: { name: string; description: string }) => {
    let id = "";
    const done = await run(async () => void (id = (await createCollection(values)).id), { failure: t("collection.failed") });
    if (done) navigate(`/collections/${id}`);
    return done;
  };

  return <CollectionFormSheet title={t("newSheet.title")} submitLabel={t("newSheet.create")} isPending={isPending} onSubmit={create} onClose={onClose} />;
};
