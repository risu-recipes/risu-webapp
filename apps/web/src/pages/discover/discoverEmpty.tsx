import type { FC } from "react";
import { Button } from "@heroui/react";
import { Compass, Library, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageState } from "@/components/states/pageState/pageState";

interface DiscoverEmptyProps {
  kind: "none" | "search" | "collections";
  search: string;
  onClear: () => void;
}

/** What Discover says when the filter finds nothing, or when there is nothing public yet. */
export const DiscoverEmpty: FC<DiscoverEmptyProps> = ({ kind, search, onClear }) => {
  const { t } = useTranslation("community");
  if (kind === "search") {
    return (
      <PageState icon={Search} title={t("discover.empty.search.title", { search })} actions={<Button variant="primary" onPress={onClear}>{t("discover.empty.clear")}</Button>}>
        {t("discover.empty.search.description")}
      </PageState>
    );
  }
  if (kind === "collections") {
    return <PageState icon={Library} title={t("discover.empty.collections.title")}>{t("discover.empty.collections.description")}</PageState>;
  }
  return <PageState icon={Compass} title={t("discover.empty.none.title")}>{t("discover.empty.none.description")}</PageState>;
};
