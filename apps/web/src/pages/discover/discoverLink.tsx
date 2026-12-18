import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { Compass } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

/** The compass next to the search of the recipe list. */
export const DiscoverLink: FC = () => {
  const { t } = useTranslation("community");
  return (
    <Link to="/discover" aria-label={t("collections.discover")} className={`${buttonVariants({ isIconOnly: true, variant: "secondary" })} shrink-0`}>
      <Compass />
    </Link>
  );
};
