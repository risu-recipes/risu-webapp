/** The event the Print entry sends; the recipe page's print layout draws itself and then opens the print dialog. */
export const PRINT_REQUEST_EVENT = "risu:print-recipe";

export function requestPrint(): void {
  window.dispatchEvent(new Event(PRINT_REQUEST_EVENT));
}

/** Resolves once the pictures in `root` (the logo) are loaded, or after `timeoutMs`, so a print never waits for long. */
export function imagesReady(root: HTMLElement | null, timeoutMs = 1500): Promise<void> {
  const images = root ? Array.from(root.querySelectorAll("img")) : [];
  const loads = images.map((image) => (image.complete || typeof image.decode !== "function" ? Promise.resolve() : image.decode().catch(() => undefined)));
  return Promise.race([Promise.all(loads).then(() => undefined), new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))]);
}
