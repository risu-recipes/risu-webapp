import userEvent from "@testing-library/user-event";

const BOX = 50;
const rect = (top: number, height: number) => ({ x: 0, y: top, top, bottom: top + height, left: 0, right: 300, width: 300, height, toJSON: () => ({}) }) as DOMRect;

/**
 * jsdom has no layout, and dnd-kit moves by geometry: stack the `.sortable-item` rows 50 px apart and let their parent span
 * them all. Returns the restore function.
 */
export function stubSortableLayout(): () => void {
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function getBoundingClientRect(this: Element) {
    const rows = [...this.children].filter((child) => child.classList.contains("sortable-item"));
    if (rows.length > 0) return rect(0, rows.length * BOX);
    const item = this.closest(".sortable-item");
    if (item?.parentElement) return rect([...item.parentElement.children].filter((child) => child.classList.contains("sortable-item")).indexOf(item) * BOX, BOX);
    return rect(0, 0);
  };
  return () => {
    Element.prototype.getBoundingClientRect = original;
  };
}

/** Picks the row up by its handle, moves it `steps` places (negative is up) and drops it, as a keyboard user does */
export async function dragWithKeyboard(handle: HTMLElement, steps: number) {
  // The keyboard sensor starts listening for arrows one tick after the pick-up
  const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
  handle.focus();
  await userEvent.keyboard(" ");
  await tick();
  for (let i = 0; i < Math.abs(steps); i++) {
    await userEvent.keyboard(steps < 0 ? "{ArrowUp}" : "{ArrowDown}");
    await tick();
  }
  await userEvent.keyboard(" ");
}
