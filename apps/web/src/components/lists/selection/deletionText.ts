interface Named {
  title: string;
  ownerName: string;
}

export interface Deletion {
  /** The viewer's own, which are deleted for good */
  own: Named[];
  /** Other people's, which are only removed from the viewer's saved ones */
  saved: Named[];
  /** These stay */
  household: Named[];
}

export function deletionText(deletion: Deletion, say: (group: keyof Deletion, about: { count: number; title: string; name: string }) => string): string {
  return (["own", "saved", "household"] as const)
    .flatMap((group) => {
      const [first] = deletion[group];
      return first ? say(group, { count: deletion[group].length, title: first.title, name: first.ownerName }) : [];
    })
    .join(" ");
}
