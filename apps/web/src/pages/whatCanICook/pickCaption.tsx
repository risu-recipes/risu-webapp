import type { FC } from "react";
import type { FindStart } from "@/utils/whatCanICook/findParams";
import { Trans, useTranslation } from "react-i18next";

interface PickCaptionProps {
  start: FindStart;
  /** Undefined while it is not known what is picked */
  count: number | undefined;
}

/** The line above the button: "3 picked." for foods, "2 picked. Matched by ingredients, style and time." for recipes, or what to do */
export const PickCaption: FC<PickCaptionProps> = ({ start, count }) => {
  const { t } = useTranslation("find");
  const key = start === "foods" ? "have" : "like";
  if (count === undefined) return "\u00A0";
  if (count === 0) return t(`${key}.none`);
  return <Trans t={t} i18nKey={`${key}.picked`} values={{ count }} components={{ strong: <strong className="hint-emphasis" /> }} />;
};
