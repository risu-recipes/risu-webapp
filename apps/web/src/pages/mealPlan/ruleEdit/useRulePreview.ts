import type { PreviewFilters } from "../utils/ruleForm";
import { useEffect, useState } from "react";
import { previewRule } from "../../../api/mealPlan";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";

/** How many recipes match the filters; follows the form once it has been still for a moment. Null until the first answer. */
export function useRulePreview(filters: PreviewFilters): number | null {
  const [matchCount, setMatchCount] = useState<number | null>(null);
  const key = useDebouncedValue(JSON.stringify(filters));

  useEffect(() => {
    const controller = new AbortController();
    previewRule(JSON.parse(key) as PreviewFilters, controller.signal).then(
      ({ matchCount: count }) => setMatchCount(count),
      (error: unknown) => {
        if (!controller.signal.aborted) console.error(error);
      }
    );
    return () => controller.abort();
  }, [key]);

  return matchCount;
}
