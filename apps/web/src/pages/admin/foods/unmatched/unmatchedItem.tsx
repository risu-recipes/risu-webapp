import type { UnmatchedFoodName } from "@risu/shared/foods/foodApi";
import type { FC } from "react";
import { Accordion, Button, buttonVariants } from "@heroui/react";
import { fitsAsFoodName, maxFoodNameLength } from "@risu/shared/foods/foodApi";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { AsyncButton } from "../../../../components/asyncButton/asyncButton";

interface UnmatchedItemProps {
  item: UnmatchedFoodName;
  isPending: boolean;
  onAddSpelling: () => Promise<unknown>;
  onChooseFood: () => void;
  onIgnore: () => Promise<unknown>;
}

/**
 * One name that matches no food: opens to the suggested food, if any, and the ways to deal with it. A name too long
 * for a spelling can only become a new food (its name cut to fit) or be ignored.
 */
export const UnmatchedItem: FC<UnmatchedItemProps> = ({ item, isPending, onAddSpelling, onChooseFood, onIgnore }) => {
  const { t } = useTranslation("foods");
  const newFood = `/admin/foods/new?${new URLSearchParams({ name: item.name, language: item.language })}`;
  const fits = fitsAsFoodName(item.name);
  const offersNewFoodBelow = !item.suggestion || !fits;
  return (
    <Accordion.Item id={item.name}>
      <Accordion.Heading>
        <Accordion.Trigger>
          <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
            <span className="truncate">{item.name}</span>{" "}
            <span className="hint shrink-0">{t("unmatched.recipes", { count: item.recipes })}</span>
          </span>
          <Accordion.Indicator />
        </Accordion.Trigger>
      </Accordion.Heading>
      <Accordion.Panel>
        <Accordion.Body className="flex flex-col gap-3">
          {!fits ? (
            <p className="hint">{t("unmatched.tooLong", { max: maxFoodNameLength })}</p>
          ) : item.suggestion ? (
            <>
              <p>
                <Trans t={t} i18nKey="unmatched.suggestion" values={{ name: item.suggestion.name }} components={{ strong: <strong className="font-semibold" /> }} />
              </p>
              <div className="flex flex-wrap gap-2">
                <AsyncButton variant="primary" size="sm" isDisabled={isPending} onPress={onAddSpelling}>{t("unmatched.addSpelling")}</AsyncButton>
                <Link to={newFood} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("unmatched.newFood")}</Link>
              </div>
            </>
          ) : (
            <p className="hint">{t("unmatched.noSuggestion")}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {fits && <Button variant="secondary" size="sm" isDisabled={isPending} onPress={onChooseFood}>{t("unmatched.chooseFood")}</Button>}
            {offersNewFoodBelow && <Link to={newFood} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("unmatched.newFood")}</Link>}
            <AsyncButton variant="tertiary" size="sm" isDisabled={isPending} onPress={onIgnore}>{t("unmatched.ignore")}</AsyncButton>
          </div>
        </Accordion.Body>
      </Accordion.Panel>
    </Accordion.Item>
  );
};
