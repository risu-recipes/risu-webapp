import type { UnmatchedFoodName } from "@risu/shared/foods/foodApi";
import type { FC } from "react";
import { Accordion, Card } from "@heroui/react";
import { foodNameIn } from "@risu/shared/foods/search";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AsyncButton } from "../../../../components/asyncButton/asyncButton";
import { ErrorState } from "../../../../components/errorState/errorState";
import { RowsLoading } from "../../../../components/loading/rowsLoading";
import { SubPage } from "../../../../components/subPage/subPage";
import { FoodPickerSheet } from "../foodPicker/foodPickerSheet";
import { UnmatchedItem } from "./unmatchedItem";
import { useUnmatched } from "./useUnmatched";

/** `/admin/foods/unmatched`: ingredient names that match no food, most common first, to link or ignore one by one */
export const Unmatched: FC = () => {
  const { t, i18n } = useTranslation("foods");
  const { list, error, retry, isPending, addSpelling, ignore, unignore } = useUnmatched();
  const [choosingFor, setChoosingFor] = useState<UnmatchedFoodName>();

  if (error !== undefined && !list) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("unmatched.title")} backTo="/admin/foods" intro={t("unmatched.intro")}>
      <p className="hint px-1">{t("unmatched.privacy")}</p>
      {!list ? (
        <RowsLoading variant="menu" trailing="chip" />
      ) : list.items.length === 0 ? (
        <p className="hint px-1">{t("unmatched.empty")}</p>
      ) : (
        <Card className="list-card">
          <Accordion aria-label={t("unmatched.title")}>
            {list.items.map((item) => (
              <UnmatchedItem
                key={item.name}
                item={item}
                isPending={isPending}
                onAddSpelling={async () => item.suggestion && addSpelling(item, item.suggestion)}
                onChooseFood={() => setChoosingFor(item)}
                onIgnore={() => ignore(item)}
              />
            ))}
          </Accordion>
        </Card>
      )}
      {list && list.ignored.length > 0 && (
        <Card className="list-card">
          <Accordion>
            <Accordion.Item id="ignored">
              <Accordion.Heading>
                <Accordion.Trigger>
                  {t("unmatched.ignored", { count: list.ignored.length })}
                  <Accordion.Indicator />
                </Accordion.Trigger>
              </Accordion.Heading>
              <Accordion.Panel>
                <Accordion.Body>
                  <ul className="flex flex-col gap-2" aria-label={t("unmatched.ignored", { count: list.ignored.length })}>
                    {list.ignored.map((name) => (
                      <li key={name} className="flex items-center justify-between gap-3">
                        <span className="truncate">{name}</span>
                        <AsyncButton variant="tertiary" size="sm" aria-label={t("unmatched.unignoreName", { name })} isDisabled={isPending} onPress={() => unignore(name)}>
                          {t("unmatched.unignore")}
                        </AsyncButton>
                      </li>
                    ))}
                  </ul>
                </Accordion.Body>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>
        </Card>
      )}
      {choosingFor && (
        <FoodPickerSheet
          onClose={() => setChoosingFor(undefined)}
          onPick={(food) => {
            const item = choosingFor;
            setChoosingFor(undefined);
            void addSpelling(item, { id: food.id, name: foodNameIn(food, i18n.language) });
          }}
        />
      )}
    </SubPage>
  );
};
