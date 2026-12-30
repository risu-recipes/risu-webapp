import type { CommunityRecipe } from "@risu/shared/community";
import type { FC } from "react";
import { Link } from "@heroui/react";
import { isSourceKey } from "@risu/shared/source";
import { BookOpen, ExternalLink, Waypoints } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";

interface RecipePlaceProps {
  remote: Pick<CommunityRecipe, "ownerName" | "server" | "originalUrl">;
}

/** Only names of maker and server: there is no profile to open. A source is linked, as they ask for credit */
export const RecipePlace: FC<RecipePlaceProps> = ({ remote: { ownerName, server, originalUrl } }) => {
  const { t } = useTranslation(["communities", "sources"]);
  const isSource = isSourceKey(server.key);
  const PlaceIcon = isSource ? BookOpen : Waypoints;
  const grey = <span className="text-muted font-normal" />;
  const page = originalUrl ? <Link href={originalUrl} target="_blank" rel="noopener noreferrer" /> : <span />;
  return (
    <p className="flex items-center gap-2 font-medium">
      <PlaceIcon className="text-muted size-4 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">
        {isSource ? (
          <Trans t={t} i18nKey={ownerName === server.name ? "sources:from" : "sources:byFrom"} values={{ name: ownerName, source: server.name }} components={{ grey, page }} />
        ) : (
          <Trans t={t} i18nKey="byOn" values={{ name: ownerName, server: server.name }} components={{ server: grey }} />
        )}
      </span>
      {originalUrl && <ExternalLink className="text-muted size-3.5 shrink-0" aria-hidden />}
    </p>
  );
};
