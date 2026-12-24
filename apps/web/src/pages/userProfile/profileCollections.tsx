import type { FC } from "react";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { listPublicCollections } from "@/api/collections";
import { CollectionCard } from "@/components/collection/collectionCard/collectionCard";
import { CardGrid } from "@/components/lists/cardGrid/cardGrid";
import { useAuth } from "@/contexts/authContext";
import { useAsync } from "@/hooks/useAsync";

/**
 * The public collections of one person, for their profile page: a titled grid, or nothing while there are
 * none (or they are loading or failed), so the profile has no empty section.
 */
export const ProfileCollections: FC<{ ownerId: string }> = ({ ownerId }) => {
  const { t } = useTranslation("community");
  const { user } = useAuth();
  const load = useCallback(() => listPublicCollections({ ownerId, pageSize: 24 }), [ownerId]);
  const { data } = useAsync(load);
  if (!data || data.items.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="section-label">{t("profile.title")}</h2>
      <CardGrid>
        {data.items.map((collection) => (
          <CollectionCard key={collection.id} collection={collection} viewerId={user?.id} />
        ))}
      </CardGrid>
    </section>
  );
};
