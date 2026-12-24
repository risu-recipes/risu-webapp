import type { FC } from "react";
import type { RecipeSource } from "@/models/recipe";
import { Link } from "@heroui/react";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { getSourceLabel, parseHttpUrl } from "@/utils/recipeUtils/normalizeSources";

interface RecipeSourcesProps {
  sources?: RecipeSource[];
}

/** "Source: a, b" line; only http(s) URLs become links. */
export const RecipeSources: FC<RecipeSourcesProps> = ({ sources = [] }) => {
  const { t } = useTranslation("recipe");
  if (!sources.length) return null;

  return (
    <p className="hint">
      {t("sources.label")}
      {" "}
      {sources.map((source, index) => {
        const url = parseHttpUrl(source.url);
        return (
          // Sources have no id, and the list does not change while it is shown
          // eslint-disable-next-line react/no-array-index-key
          <Fragment key={index}>
            {index > 0 && ", "}
            {url ? (
              <Link
                href={url.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {getSourceLabel(source)}
                <Link.Icon />
              </Link>
            ) : (
              getSourceLabel(source)
            )}
          </Fragment>
        );
      })}
    </p>
  );
};
