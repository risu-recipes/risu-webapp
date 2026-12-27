import type { ListChange } from "./useListEditing";
import { useMemo, useState } from "react";
import { useListEditing } from "./useListEditing";

/** Also holds which group's name is being typed */
export interface GroupEditing<T> {
  update: (index: number, change: (group: T) => T) => void;
  move: (index: number, up: boolean) => void;
  remove: (index: number) => void;
  setNaming: (index: number | null) => void;
}

/** Groups have no id, so key by position */
export const groupKey = (index: number) => `group-${index}`;

/** `empty` is one unnamed group, so there is always one to add to */
export const atLeastOne = <T>(groups: T[], empty: T[]): T[] => (groups.length > 0 ? groups : empty);

/** "Add group": name the only, headingless group, or add another */
export interface GroupAdding {
  /** Null when the only group is named or there are several */
  nameOnly: (() => void) | null;
  /** Null while the only group is empty and unnamed */
  addAnother: (() => void) | null;
}

/** At least one group; new ones open their name field. Stable handlers, so unchanged groups skip rendering. */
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
