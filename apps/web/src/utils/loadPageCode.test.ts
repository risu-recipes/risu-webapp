import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { preloadPages } from "./lazyPage";
import { loadPageCode, PageUnreachableError } from "./loadPageCode";

const reload = vi.fn();
const chunkError = new TypeError("Failed to fetch dynamically imported module: /assets/recipe-abc.js");
const failing = () => Promise.reject(chunkError);
const serverAnswers = (ok: boolean) => vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: ok ? 200 : 502 })));

describe("loadPageCode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.stubGlobal("location", { ...window.location, reload });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("hands over the code and asks the server nothing", async () => {
    serverAnswers(true);
    await expect(loadPageCode(async () => "code")).resolves.toBe("code");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reloads once for the code of an older release, then shows the error", async () => {
    serverAnswers(true);
    const settled = vi.fn();
    void loadPageCode(failing).then(settled, settled);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(settled).not.toHaveBeenCalled();
    await expect(loadPageCode(failing)).rejects.toBe(chunkError);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload while the server answers with an error", async () => {
    serverAnswers(false);
    await expect(loadPageCode(failing)).rejects.toBeInstanceOf(PageUnreachableError);
    expect(reload).not.toHaveBeenCalled();
  });

  it("does not reload without a connection", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(loadPageCode(failing)).rejects.toBeInstanceOf(PageUnreachableError);
    expect(reload).not.toHaveBeenCalled();
  });

  it("leaves a page that fails while preloading alone", async () => {
    serverAnswers(true);
    await preloadPages([failing]);
    expect(fetch).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
