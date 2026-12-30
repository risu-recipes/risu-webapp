import { foodLanguageOf } from "@risu/shared/foods/search";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { listAdminFoods } from "@/api/foods";
import { useAsync } from "@/hooks/useAsync";
import { useAdminListPaging, useAdminListParams } from "@/pages/admin/pagedList/useAdminListParams";
import { FOODS_PAGE_SIZE } from "../useAdminFoods";

const noFilters = [] as const;

export function useUnchecked() {
  const { i18n } = useTranslation();
  const language = foodLanguageOf(i18n.language);
  const params = useAdminListParams(noFilters);
  const { page, show } = params;
  const load = useCallback(() => listAdminFoods({ filter: "unchecked", language, page, pageSize: FOODS_PAGE_SIZE }), [language, page]);
  const { data, error, retry } = useAsync(load);
  const { pages } = useAdminListPaging(data, params);
  return { language, data, error, retry, page, pages, setPage: (next: number) => show("", undefined, next) };
}
