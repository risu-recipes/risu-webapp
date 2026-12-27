/** A selection is its own history entry, so back ends it; its state holds only an id */
interface SelectingState {
  selecting: string;
}

export const newSelectingState = (): SelectingState => ({ selecting: String(Date.now()) });

export function selectionIdOf(state: unknown): string | undefined {
  if (typeof state !== "object" || state === null) return undefined;
  const { selecting } = state as Partial<SelectingState>;
  return typeof selecting === "string" ? selecting : undefined;
}
