import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { ErrorState } from "../../../components/errorState/errorState";
import { Content } from "../../../components/layouts/content";
import { HeaderGridLoading } from "../../../components/loading/headerGridLoading";
import { PageHeader } from "../../../components/pageHeader/pageHeader";
import { useAuth } from "../../../contexts/authContext";
import { useCollection } from "../../../hooks/useCollection";
import { useCollections } from "../../../hooks/useCollections";
import { CollectionBody } from "./collectionBody";
import { CollectionMissing } from "./collectionMissing";

/** Whether the collection is one the viewer saved, which is the only way to still know of a private one */
const MissingForUser: FC<{ id: string }> = ({ id }) => {
  const { items } = useCollections();
  return <CollectionMissing id={id} isSaved={items.some((item) => item.id === id)} />;
};

/** `/collections/:id` */
export const CollectionPage: FC = () => {
  const { t } = useTranslation("community");
  const { id = "" } = useParams();
  const { user } = useAuth();
  const { collection, isLoading, isMissing, isError, retry, reload } = useCollection(id);

  if (isLoading) {
    return (
      <div className="flex flex-1 flex-col">
        <PageHeader title={t("collection.title")} />
        <Content narrow className="gap-4">
          <HeaderGridLoading variant="collection" />
        </Content>
      </div>
    );
  }
  if (isError || (!isMissing && !collection)) return <ErrorState onRetry={retry} />;

  const missing = user ? <MissingForUser id={id} /> : <CollectionMissing id={id} isSaved={false} />;

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader title={t("collection.title")} />
      {collection ? (
        <Content narrow pageFooter className="gap-4">
          <CollectionBody collection={collection} viewerId={user?.id} onChanged={reload} />
        </Content>
      ) : missing}
    </div>
  );
};
