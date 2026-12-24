import type { FC } from "react";
import type { EmptyKind } from "@/utils/collections/collectionList";
import { Library, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageState } from "@/components/states/pageState/pageState";

interface EmptyCollectionsProps {
  kind: EmptyKind;
  search: string;
}

/** Why no collection shows. Without any at all the "New collection" tile stands above, so a line of text is enough. */
export const EmptyCollections: FC<EmptyCollectionsProps> = ({ kind, search }) => {
  const { t } = useTranslation("community");
  switch (kind) {
    case "none":
      return <p className="hint text-center">{t("collections.empty.none.description")}</p>;
    case "search":
      return <PageState icon={Search} title={t("collections.empty.search.title", { search })}>{t("collections.empty.search.description")}</PageState>;
    default:
      return <PageState icon={Library} title={t(`collections.empty.${kind}.title`)}>{t(`collections.empty.${kind}.description`)}</PageState>;
  }
};
