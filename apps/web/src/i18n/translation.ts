/**
 * The shape another language must give for an English namespace: the same
 * keys, any text. A missing or misspelled key fails the typecheck.
 */
export type Translation<T> = {
  [K in keyof T]: T[K] extends string ? string : Translation<T[K]>;
};
