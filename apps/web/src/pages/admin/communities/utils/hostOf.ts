/** "recipes.example.org" of "https://recipes.example.org": how people tell servers apart. With http the whole address, as it is unusual */
export function hostOf(origin: string): string {
  return origin.replace(/^https:\/\//, "");
}
