import type { UsdaFood } from "@risu/shared/foods/foodData";
import type { FC } from "react";
import { Card, ListBox, SearchField } from "@heroui/react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { searchUsda } from "../../../../api/foods";
import { RowsLoading } from "../../../../components/loading/rowsLoading";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { SectionError } from "../../../../components/sectionError/sectionError";
import { useAsync } from "../../../../hooks/useAsync";
import { useDebouncedValue } from "../../../../hooks/useDebouncedValue";
import { formatNumber } from "../../../../utils/numberUtils";
import { usdaFigures } from "../utils/foodForm";

interface UsdaSheetProps {
  /** What the search starts with, the food's English name */
  initialText: string;
  onPick: (result: UsdaFood) => void;
  onClose: () => void;
}

/** "Fill in from USDA": searches the USDA reference list and gives back the food picked, with its nutrition per 100 g */
export const UsdaSheet: FC<UsdaSheetProps> = ({ initialText, onPick, onClose }) => {
  const { t } = useTranslation("foods");
  const [text, setText] = useState(initialText);
  const query = useDebouncedValue(text.trim());
  const { data, error, isLoading, retry } = useAsync(useCallback(() => (query ? searchUsda(query) : Promise.resolve([])), [query]));
  const results = data ?? [];
  const byId = new Map(results.map((result) => [String(result.id), result]));

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("usda.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        <p className="hint">{t("usda.intro")}</p>
        <SearchField fullWidth autoFocus aria-label={t("usda.search")} value={text} onChange={setText}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={t("usda.search")} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        {error !== undefined && <SectionError variant="plain" message={t("usda.failed")} onRetry={retry} />}
        {isLoading && query !== "" && <RowsLoading variant="menu" lines={2} count={3} />}
        {data && query !== "" && results.length === 0 && <p className="hint px-1">{t("usda.empty")}</p>}
        {results.length > 0 && (
          <Card className="list-card">
            <ListBox
              aria-label={t("usda.title")}
              onAction={(key) => {
                const result = byId.get(String(key));
                if (result) onPick(result);
              }}
            >
              {results.map((result) => (
                <ListBox.Item key={result.id} id={String(result.id)} textValue={result.name}>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="row-title">{result.name}</span>
                    <span className="hint">{t("usda.row", usdaFigures(result.nutrition, formatNumber))}</span>
                  </span>
                </ListBox.Item>
              ))}
            </ListBox>
          </Card>
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={onClose} />
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
