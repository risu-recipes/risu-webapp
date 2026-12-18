/** The recipes loaded so far followed by the next page; one that moved to the next page meanwhile is not shown twice */
export function appendRecipes<T extends { id: string }>(current: T[], next: T[]): T[] {
  const seen = new Set(current.map((recipe) => recipe.id));
  return [...current, ...next.filter((recipe) => !seen.has(recipe.id))];
}

/** Whether a further page of recipes, which added `added` new ones, was the last; one that adds nothing ends it too, since the list shifted under the pages */
export function reachedLastPage(page: { page: number; pageSize: number; total: number }, added: number): boolean {
  return added === 0 || page.page * page.pageSize >= page.total;
}
