/** Await between items; yields to requests once `maxMs` is used up */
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
