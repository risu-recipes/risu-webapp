import { CodedHttpException } from "../../http/errors";

export type ShortIdKind = "r" | "item" | "list" | "meal" | "slot";

const isIdField = (field: string) => /^ids?$|Ids?$/.test(field);

/** The AI has to repeat ids, so it gets short ones. It can only name what it was shown */
export function createShortIds() {
  const shortOf = new Map<string, string>();
  const idOf = new Map<string, string>();
  const counts = new Map<ShortIdKind, number>();

  const name = (short: string, id: string) => {
    idOf.set(short, id);
    return short;
  };

  function expandId(short: unknown): unknown {
    if (typeof short !== "string") return short;
    const id = idOf.get(short);
    if (!id) {
      throw new CodedHttpException(400, "validation_failed", `There is no id "${short.slice(0, 50)}"; use only ids you were given`);
    }
    return id;
  }

  function expand(value: unknown, isId = false): unknown {
    if (Array.isArray(value)) return value.map((inner) => expand(inner, isId));
    if (typeof value === "object" && value !== null) return Object.fromEntries(Object.entries(value).map(([field, inner]) => [field, expand(inner, isIdField(field))]));
    return isId ? expandId(value) : value;
  }

  return {
    name,
    /** Always the same one for the same id */
    shorten(kind: ShortIdKind, id: string): string {
      const known = shortOf.get(id);
      if (known) return known;
      const count = (counts.get(kind) ?? 0) + 1;
      counts.set(kind, count);
      const short = name(`${kind}${count}`, id);
      shortOf.set(id, short);
      return short;
    },
    idOf: (short: string) => idOf.get(short),
    /** With real ids in all fields that hold ids; throws for unknown ones */
    expand: (input: Record<string, unknown>) => expand(input) as Record<string, unknown>,
  };
}
export type ShortIds = ReturnType<typeof createShortIds>;
