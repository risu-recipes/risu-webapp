/**
 * For long work on the server's one thread: await the returned function between two items. Once the work has kept the
 * thread for `maxMs`, waiting requests have their turn before it goes on.
 */
export function createGiveWay(maxMs = 20): () => Promise<void> {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < maxMs) {
      return;
    }
    await Bun.sleep(0);
    since = performance.now();
  };
}
