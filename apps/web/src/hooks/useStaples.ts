import type { Staples } from "@risu/shared/foods/pantry";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getStaples, saveStaples } from "../api/cook";
import { useLive } from "../contexts/liveContext";
import { useAsync } from "./useAsync";
import { useToastAction } from "./useToastAction";

/**
 * The pantry basics, which count as there in every search (the household's while the user is in one), and a save that shows the result at once. Joining
 * or leaving a household changes whose list it is, so it loads again then, as after a reconnect.
 */
export function useStaples() {
  const { t } = useTranslation("home");
  const { household } = useLive();
  const { data, error, retry } = useAsync(getStaples, household);
  const [saved, setSaved] = useState<{ staples: Staples; version: number; replaces: Staples | undefined }>();
  const { run } = useToastAction();

  /** Answers whether it worked */
  const save = (foodIds: string[]) =>
    run(async () => {
      const staples = await saveStaples(foodIds);
      setSaved((previous) => ({ staples, version: (previous?.version ?? 0) + 1, replaces: data }));
    }, { failure: t("staples.saveFailed") });

  // What was loaded after the save is newer (another device changed it, or it is another household's list)
  const current = saved?.replaces === data ? saved : undefined;
  /** `version` counts the saves, so what depends on the staples can load again */
  return { staples: current?.staples ?? data, version: saved?.version ?? 0, error, retry, save };
}
