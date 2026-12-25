import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const location = { assign: vi.fn(), reload: vi.fn() };

/** What the browser sends when it shows a page: `persisted` says that it came out of the back-forward cache */
function showPage(persisted: boolean) {
  const event = new Event("pageshow");
  Object.defineProperty(event, "persisted", { value: persisted });
  window.dispatchEvent(event);
}

async function load() {
  vi.resetModules();
  return import("./leaveSignedOut");
}

describe("leaving the page signed out", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("location", location);
  });

  afterEach(() => {
    document.body.hidden = false;
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("forgets what the account left on the device, blanks the page and loads the start page", async () => {
    const { leaveSignedOut } = await load();
    localStorage.setItem("risu.stepProgress", "{}");
    localStorage.setItem("risu.recipeView", "cards");
    leaveSignedOut();
    expect(Object.keys(localStorage)).toEqual(["risu.recipeView"]);
    expect(document.body.hidden).toBe(true);
    expect(location.assign).toHaveBeenCalledWith("/");
  });

  it("loads the page anew when 'Back' brings it out of the browser's cache, instead of showing the account again", async () => {
    const { leaveSignedOut, onPageRestored } = await load();
    const readSession = vi.fn();
    const stop = onPageRestored(readSession);
    leaveSignedOut();
    showPage(true);
    expect(location.reload).toHaveBeenCalledTimes(1);
    expect(readSession).not.toHaveBeenCalled();
    stop();
  });

  it("reads the session again when a page that was not signed out comes back", async () => {
    const { onPageRestored } = await load();
    const readSession = vi.fn();
    const stop = onPageRestored(readSession);
    showPage(true);
    expect(readSession).toHaveBeenCalledTimes(1);
    expect(location.reload).not.toHaveBeenCalled();
    stop();
    showPage(true);
    expect(readSession).toHaveBeenCalledTimes(1);
  });

  it("does nothing for the first showing of a page", async () => {
    const { onPageRestored } = await load();
    const readSession = vi.fn();
    const stop = onPageRestored(readSession);
    showPage(false);
    expect(readSession).not.toHaveBeenCalled();
    expect(location.reload).not.toHaveBeenCalled();
    stop();
  });
});
