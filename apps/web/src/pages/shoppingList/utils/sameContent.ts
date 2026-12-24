/**
 * For `memo`: whether the props are the same, with the one called `compared` (plain data that is built anew on every render)
 * compared by what is in it.
 */
export function sameContent<Props extends object>(before: Props, after: Props, compared: keyof Props): boolean {
  const names = Object.keys({ ...before, ...after }) as (keyof Props)[];
  return names.every((name) =>
    before[name] === after[name] || (name === compared && JSON.stringify(before[name]) === JSON.stringify(after[name]))
  );
}
