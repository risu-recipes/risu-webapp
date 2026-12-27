import type { CookScope } from "@risu/shared/cook";
import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { SearchSparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { findPath, findSearchOf } from "@/utils/whatCanICook/findParams";

export const CookLink: FC<{ from: CookScope }> = ({ from }) => {
  const { t } = useTranslation("find");
  return (
    <Link to={findPath + findSearchOf({ from })} aria-label={t("title")} className={`${buttonVariants({ isIconOnly: true, variant: "secondary" })} shrink-0`}>
      <SearchSparkles />
    </Link>
  );
};
