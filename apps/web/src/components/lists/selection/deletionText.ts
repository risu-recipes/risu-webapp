interface Named {
  title: string;
  /** Who it is by */
  ownerName: string;
}

export interface Deletion {
  /** The viewer's own, which are gone for good */
  own: Named[];
  /** Other people's, which only leave the saved ones */
  saved: Named[];
  /** The household's, which stay */
  household: Named[];
}

/** What becomes of each of the selected items; `say` has the sentence for each group */
export function deletionText(deletion: Deletion, say: (group: keyof Deletion, about: { count: number; title: string; name: string }) => string): string {
  return (["own", "saved", "household"] as const)
    .flatMap((group) => {
      const [first] = deletion[group];
      return first ? say(group, { count: deletion[group].length, title: first.title, name: first.ownerName }) : [];
    })
    .join(" ");
}
