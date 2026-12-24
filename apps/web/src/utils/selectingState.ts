/**
 * Selecting recipes or collections of a list is an entry of its own in the browser's history, so the back button ends it. The entry's
 * state holds an id that tells one selection from another; the selected items themselves are not kept in it.
 */
interface SelectingState {
  selecting: string;
}

/** The state for the entry of a new selection */
export const newSelectingState = (): SelectingState => ({ selecting: String(Date.now()) });

/** The id of the selection a history entry stands for, from `useLocation().state`; undefined for every other entry */
export function selectionIdOf(state: unknown): string | undefined {
  if (typeof state !== "object" || state === null) return undefined;
  const { selecting } = state as Partial<SelectingState>;
  return typeof selecting === "string" ? selecting : undefined;
}
