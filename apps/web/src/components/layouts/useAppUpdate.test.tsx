import { toast } from "@heroui/react";
import { act, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { request } from "@/api/client";
import { renderHookWithProviders } from "@/test/renderWithProviders";
import { forgetServerVersion, noteServerVersion } from "@/utils/serverVersion";
import { useAppUpdate } from "./useAppUpdate";

const reload = vi.fn();
let answer: (response: Response) => void;

/** The app at "/", on a server that was updated since when `versions` says so */
const open = (...versions: string[]) => {
  versions.forEach(noteServerVersion);
  const { router } = renderHookWithProviders(() => useAppUpdate(), { route: "/" });
  return { goTo: (to: string) => act(() => router.navigate(to)) };
};
const serverAnswers = (ok = true) => act(async () => answer(new Response(null, { status: ok ? 200 : 502 })));

describe("useAppUpdate", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    forgetServerVersion();
    toast.clear();
    // Toasts leave with an animation
    await vi.waitFor(() => expect(toast.getQueue().visibleToasts).toEqual([]));
    vi.stubGlobal("location", { ...window.location, reload });
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => {
      answer = resolve;
    })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("does nothing while the server runs the same version, also after a restart", async () => {
    const { goTo } = open("1", "1");
    await goTo("/settings");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("loads the new app with the next change of page, not before and not for a filter in the address", async () => {
    const { goTo } = open("1", "2");
    await goTo("/?q=soup");
    expect(fetch).not.toHaveBeenCalled();
    await goTo("/settings");
    await serverAnswers();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("stays when the server does not answer, and tries again with the change after", async () => {
    const { goTo } = open("1", "2");
    await goTo("/settings");
    await serverAnswers(false);
    expect(reload).not.toHaveBeenCalled();
    await goTo("/discover");
    await serverAnswers();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("waits when the person already does something on the new page", async () => {
    const { goTo } = open("1", "2");
    await goTo("/settings");
    fireEvent.keyDown(document.body, { key: "S" });
    await serverAnswers();
    expect(reload).not.toHaveBeenCalled();
  });

  it("waits while a message is on screen, which may offer to undo something", async () => {
    const { goTo } = open("1", "2");
    act(() => void toast("Removed"));
    await goTo("/settings");
    await serverAnswers();
    expect(reload).not.toHaveBeenCalled();
  });

  it.each(["/add-recipe", "/edit/r1"])("waits when the recipe editor opens at %s, which may start with a draft", async (path) => {
    const { goTo } = open("1", "2");
    await goTo(path);
    expect(fetch).not.toHaveBeenCalled();
    await goTo("/settings");
    await serverAnswers();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("waits while something is still being sent", async () => {
    const { goTo } = open("1", "2");
    const upload = request("/me/avatar", { method: "PUT", body: new Blob() });
    const answerUpload = answer;
    await goTo("/settings");
    await serverAnswers();
    expect(reload).not.toHaveBeenCalled();

    await act(async () => answerUpload(new Response("{}")));
    await upload;
    await goTo("/discover");
    await serverAnswers();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("leaves the page alone when it was left again before the server answered", async () => {
    const { goTo } = open("1", "2");
    await goTo("/settings");
    const answerFirst = answer;
    await goTo("/discover");
    await act(async () => answerFirst(new Response()));
    expect(reload).not.toHaveBeenCalled();
    await serverAnswers();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
