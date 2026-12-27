/** For `memo`: compares the `compared` prop, rebuilt on every render, by content */
export function sameContent<Props extends object>(before: Props, after: Props, compared: keyof Props): boolean {
  const names = Object.keys({ ...before, ...after }) as (keyof Props)[];
  return names.every((name) =>
    before[name] === after[name] || (name === compared && JSON.stringify(before[name]) === JSON.stringify(after[name]))
  );
}
