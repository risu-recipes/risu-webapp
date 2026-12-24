import type { FC } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Navigate, useParams } from "react-router";
import { Content } from "@/components/layouts/content";
import { HeaderGridLoading } from "@/components/loading/headerGridLoading";
import { PageHeader } from "@/components/navigation/pageHeader/pageHeader";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAuth } from "@/contexts/authContext";
import { useCollection } from "../collection/useCollection";
import { CollectionEditor } from "./collectionEditor";

/** `/collections/:id/edit`: the owner changes everything about a collection and saves it at once. */
export const CollectionEdit: FC = () => {
  const { t } = useTranslation(["community", "common"]);
  const { id = "" } = useParams();
  const { user } = useAuth();
  const { collection, isLoading, isMissing, isError, retry } = useCollection(id);
  const page = `/collections/${id}`;

  if (isLoading) {
    return (
      <div className="flex flex-1 flex-col">
        <PageHeader title={t("community:collection.edit")} backIcon={<X />} backLabel={t("common:actions.cancel")} backTo={page} />
        <Content narrow className="gap-4">
          <HeaderGridLoading variant="collection" />
        </Content>
      </div>
    );
  }
  if (isError) return <ErrorState onRetry={retry} />;
  // The page itself says that a collection is gone, and shows someone else's
  if (isMissing || !collection || collection.owner.id !== user?.id) return <Navigate to={page} replace />;
  return <CollectionEditor key={collection.id} collection={collection} />;
};
