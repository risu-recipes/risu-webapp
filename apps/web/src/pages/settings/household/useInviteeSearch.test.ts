import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useInviteeSearch } from "./useInviteeSearch";

const mocks = vi.hoisted(() => ({ searchInvitees: vi.fn() }));

vi.mock("@/api/household", () => ({ searchInvitees: mocks.searchInvitees }));

const anna = { id: "u2", username: "anna" };
const render = () => {
  const { result, rerender } = renderHook(({ text }) => useInviteeSearch(text), { initialProps: { text: "" } });
  return { result, type: (text: string) => rerender({ text }) };
};
const settle = () => act(() => vi.advanceTimersByTimeAsync(300));

describe("useInviteeSearch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.searchInvitees.mockResolvedValue([anna]);
  });
  afterEach(() => vi.useRealTimers());

  it("asks nobody before two characters are typed", async () => {
    const { result, type } = render();
    type("@a");
    await settle();
    expect(result.current).toEqual({ state: "idle", results: [] });
    expect(mocks.searchInvitees).not.toHaveBeenCalled();
  });

  it("searches once the typing pauses, without the @ and in lower case", async () => {
    const { result, type } = render();
    type("@An");
    type("@Anna");
    expect(result.current.state).toBe("searching");
    await settle();
    expect(mocks.searchInvitees).toHaveBeenCalledTimes(1);
    expect(mocks.searchInvitees).toHaveBeenCalledWith("anna", expect.anything());
    expect(result.current).toEqual({ state: "found", results: [anna] });
  });

  it("keeps the last people on screen while it searches again, and says when there are none", async () => {
    const { result, type } = render();
    type("anna");
    await settle();
    mocks.searchInvitees.mockResolvedValue([]);
    type("annabel");
    expect(result.current).toEqual({ state: "searching", results: [anna] });
    await settle();
    expect(result.current).toEqual({ state: "empty", results: [] });
  });

  it("tells a failure, but not of a search that was given up for the next one", async () => {
    const { result, type } = render();
    mocks.searchInvitees.mockImplementationOnce((_term: string, signal: AbortSignal) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))));
    type("anna");
    await settle();
    type("annab");
    await settle();
    expect(result.current.state).toBe("found");
    mocks.searchInvitees.mockRejectedValueOnce(new Error("offline"));
    type("annabel");
    await settle();
    expect(result.current).toEqual({ state: "failed", results: [] });
  });
});
