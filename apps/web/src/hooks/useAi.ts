import type { AiAvailability } from "@risu/shared/ai";
import { useCallback } from "react";
import { getAi } from "../api/ai";
import { useAuth } from "../contexts/authContext";
import { sharedRequest } from "./sharedRequest";
import { useAsync } from "./useAsync";

// Keyed by person id
const sharedAi = sharedRequest<string, AiAvailability>(getAi);

/** After an admin changed the settings; everybody else hears of it with the next page load */
export const refreshAi = sharedAi.refresh;

const noAi = (): Promise<AiAvailability> => Promise.resolve({ available: false });

/** Whether the app offers AI. False for visitors, until the first answer and when asking fails */
export function useHasAi(): boolean {
  const { user } = useAuth();
  const userId = user?.id;
  const changes = sharedAi.useChanges();
  const load = useCallback(() => (userId ? sharedAi.load(userId) : noAi()), [userId]);
  return useAsync(load, changes).data?.available ?? false;
}
