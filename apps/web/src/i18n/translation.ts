/** Same keys as English, any text; a missing or misspelled key fails the typecheck */
export type Translation<T> = {
  [K in keyof T]: T[K] extends string ? string : Translation<T[K]>;
};
