import type { FC } from "react";
import type { EmptyKind } from "@/utils/collections/collectionList";
import { Button } from "@heroui/react";
import { Library, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageState } from "@/components/states/pageState/pageState";

interface EmptyCollectionsProps {
  kind: EmptyKind;
  search: string;
  onCreate: () => void;
}

/** Why no collection shows. Someone without any of their own can start one here. */
export const EmptyCollections: FC<EmptyCollectionsProps> = ({ kind, search, onCreate }) => {
  const { t } = useTranslation("community");
  if (kind === "search") {
    return <PageState icon={Search} title={t("collections.empty.search.title", { search })}>{t("collections.empty.search.description")}</PageState>;
  }
  const canCreate = kind === "none" || kind === "mine";
  return (
    <PageState icon={Library} title={t(`collections.empty.${kind}.title`)} actions={canCreate && <Button onPress={onCreate}>{t("collections.new")}</Button>}>
      {t(`collections.empty.${kind}.description`)}
    </PageState>
  );
};
