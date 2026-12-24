import type { ListChange } from "./useListEditing";
import { useMemo, useState } from "react";
import { useListEditing } from "./useListEditing";

/** What the groups of a section share: editing them, and which one's name is being typed */
export interface GroupEditing<T> {
  update: (index: number, change: (group: T) => T) => void;
  move: (index: number, up: boolean) => void;
  remove: (index: number) => void;
  setNaming: (index: number | null) => void;
}

/** Groups have no id of their own, so the position is the key */
export const groupKey = (index: number) => `group-${index}`;

/** The groups of a recipe, or `empty` (one group without a name) for a recipe saved or imported without any: there is always one to add to */
export const atLeastOne = <T>(groups: T[], empty: T[]): T[] => (groups.length > 0 ? groups : empty);

/** What "Add group" can do: name the only group, which shows no heading while it has no name, or add one after the others */
export interface GroupAdding {
  /** Null when the only group has a name already, or there are several */
  nameOnly: (() => void) | null;
  /** Null while the only group is empty and has no name: a second one would leave it empty above */
  addAnother: (() => void) | null;
}

/**
 * The groups of ingredients or steps, at least one. A new group starts with its name field open, ready to type. The
 * handlers keep their identity, so an unchanged group skips rendering.
 */
export function useGroups<T extends { name: string }>(groups: T[], setGroups: ListChange<T>, newGroup: () => T, isEmpty: (group: T) => boolean) {
  const { update, move, remove, add } = useListEditing(setGroups, newGroup);
  const [naming, setNaming] = useState<number | null>(null);
  const editing = useMemo((): GroupEditing<T> => ({ update, move, remove, setNaming }), [update, move, remove]);
  const only = groups.length === 1 && !groups[0]!.name.trim() ? groups[0]! : null;
  const adding: GroupAdding = {
    nameOnly: only && (() => setNaming(0)),
    addAnother: only && isEmpty(only)
      ? null
      : () => {
          add();
          setNaming(groups.length);
        },
  };
  return { editing, naming, adding };
}
