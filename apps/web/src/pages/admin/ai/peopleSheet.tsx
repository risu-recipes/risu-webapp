import type { AiPerson } from "@risu/shared/ai";
import type { FC } from "react";
import { Button, Checkbox } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { SearchBox } from "@/components/fields/searchBox/searchBox";
import { PhotoRowsLoading } from "@/components/loading/photoRowsLoading";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { usePeopleSearch } from "./usePeopleSearch";

interface PeopleSheetProps {
  isOpen: boolean;
  onClose: () => void;
  people: AiPerson[];
  onChange: (people: AiPerson[]) => void;
}

const PeopleList: FC<Pick<PeopleSheetProps, "people" | "onChange">> = ({ people, onChange }) => {
  const { t } = useTranslation("ai");
  const { search, setSearch, found, hasMore, error, retry } = usePeopleSearch();
  const isChosen = (id: string) => people.some((person) => person.id === id);

  return (
    <>
      <SearchBox label={t("admin.searchPeople")} value={search} onChange={setSearch} maxLength={100} />
      {error ? (
        <SectionError onRetry={retry} />
      ) : !found ? (
        <PhotoRowsLoading lead="checkbox" />
      ) : found.length === 0 ? (
        <p className="hint px-1">{t("admin.noPeople")}</p>
      ) : (
        <div className="flex flex-col">
          {found.map((person) => (
            <Checkbox
              key={person.id}
              className="checkbox--option"
              isSelected={isChosen(person.id)}
              onChange={(isSelected) => onChange(isSelected ? [...people, person] : people.filter(({ id }) => id !== person.id))}
            >
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <span className="row-title min-w-0 flex-1 truncate">{person.name}</span>
              </Checkbox.Content>
            </Checkbox>
          ))}
        </div>
      )}
      {hasMore && <p className="hint px-1">{t("admin.morePeople")}</p>}
    </>
  );
};

/** Ticks change the form behind it, which is saved with its own button */
export const PeopleSheet: FC<PeopleSheetProps> = ({ isOpen, onClose, people, onChange }) => {
  const { t } = useTranslation("ai");
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={(open) => !open && onClose()} title={t("admin.choosePeople")}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <PeopleList people={people} onChange={onChange} />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button variant="primary" fullWidth onPress={onClose}>{t("admin.done")}</Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
