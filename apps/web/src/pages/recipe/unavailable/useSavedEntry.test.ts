import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { useSavedEntry } from "./useSavedEntry";

const mocks = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  listSaved: vi.fn(),
  requestPublic: vi.fn(),
  unsaveRecipe: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../../../api/saved", () => ({ listSaved: mocks.listSaved, requestPublic: mocks.requestPublic, unsaveRecipe: mocks.unsaveRecipe }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const saved = (patch = {}) => ({
  recipeId: "r1",
  title: "Lentil salad",
  owner: { id: "u2", displayName: "Anna" },
  available: false,
  savedAt: "2026-12-01T00:00:00Z",
  requestedAt: null,
  deletedAt: null,
  askable: true,
  ...patch,
});

const render = () => {
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    createElement(MemoryRouter, { initialEntries: ["/recipe/r1"] }, createElement(Routes, null, createElement(Route, { path: "*", element: children })));
  return renderHook(() => ({ saved: useSavedEntry("r1"), path: useLocation().pathname }), { wrapper });
};

describe("useSavedEntry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.user = { id: "u1" };
    mocks.listSaved.mockResolvedValue([saved()]);
    mocks.requestPublic.mockResolvedValue({ requestedAt: "2026-12-16T00:00:00Z" });
    mocks.unsaveRecipe.mockResolvedValue(undefined);
  });

  it("reports a failed load of the saved list instead of no entry, and loads it again", async () => {
    mocks.listSaved.mockRejectedValueOnce(new Error("down"));
    const { result } = render();
    await waitFor(() => expect(result.current.saved.error).toBeTruthy());
    act(() => result.current.saved.retry());
    await waitFor(() => expect(result.current.saved.entry?.title).toBe("Lentil salad"));
    expect(result.current.saved.error).toBeUndefined();
  });

  it("does not ask when the API says it is pointless", async () => {
    mocks.listSaved.mockResolvedValue([saved({ askable: false })]);
    const { result } = render();
    await waitFor(() => expect(result.current.saved.entry?.title).toBe("Lentil salad"));
    await act(() => result.current.saved.ask());
    expect(mocks.requestPublic).not.toHaveBeenCalled();
  });

  it("does not ask for a deleted recipe", async () => {
    mocks.listSaved.mockResolvedValue([saved({ deletedAt: "2026-12-10T00:00:00Z", askable: false })]);
    const { result } = render();
    await waitFor(() => expect(result.current.saved.entry?.title).toBe("Lentil salad"));
    await act(() => result.current.saved.ask());
    expect(mocks.requestPublic).not.toHaveBeenCalled();
  });

  it("finds the unavailable saved entry of the recipe", async () => {
    const { result } = render();
    expect(result.current.saved.isLoading).toBe(true);
    await waitFor(() => expect(result.current.saved.isLoading).toBe(false));
    expect(result.current.saved.entry?.title).toBe("Lentil salad");
    expect(result.current.saved.hasAsked).toBe(false);
  });

  it("has no entry for a recipe the viewer did not save, or a visitor", async () => {
    mocks.listSaved.mockResolvedValue([saved({ recipeId: "other" })]);
    const { result } = render();
    await waitFor(() => expect(result.current.saved.isLoading).toBe(false));
    expect(result.current.saved.entry).toBeNull();

    mocks.user = null;
    const visitor = render();
    await waitFor(() => expect(visitor.result.current.saved.isLoading).toBe(false));
    expect(visitor.result.current.saved.entry).toBeNull();
    expect(mocks.listSaved).toHaveBeenCalledTimes(1);
  });

  it("asks the owner and remembers it", async () => {
    const { result } = render();
    await waitFor(() => expect(result.current.saved.entry).not.toBeNull());
    await act(() => result.current.saved.ask());
    expect(mocks.requestPublic).toHaveBeenCalledWith("r1");
    expect(mocks.toast.success).toHaveBeenCalledWith("Request sent to Anna");
    expect(result.current.saved.hasAsked).toBe(true);
  });

  it("counts a refused second request (rate limit) as asked", async () => {
    mocks.requestPublic.mockRejectedValue(new ApiRequestError(429, "rate_limited", "x"));
    const { result } = render();
    await waitFor(() => expect(result.current.saved.entry).not.toBeNull());
    await act(() => result.current.saved.ask());
    expect(result.current.saved.hasAsked).toBe(true);
    expect(mocks.toast.danger).not.toHaveBeenCalled();
  });

  it("tells when the request failed", async () => {
    mocks.requestPublic.mockRejectedValue(new ApiRequestError(500, "internal", "x"));
    const { result } = render();
    await waitFor(() => expect(result.current.saved.entry).not.toBeNull());
    await act(() => result.current.saved.ask());
    expect(result.current.saved.hasAsked).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalledWith("Could not send the request.");
  });

  it("removes the recipe from the saved ones and goes home", async () => {
    const { result } = render();
    await waitFor(() => expect(result.current.saved.entry).not.toBeNull());
    await act(() => result.current.saved.remove());
    expect(mocks.unsaveRecipe).toHaveBeenCalledWith("r1");
    expect(result.current.path).toBe("/");
  });

  it("knows a request of the last week was sent already", async () => {
    mocks.listSaved.mockResolvedValue([saved({ requestedAt: new Date().toISOString() })]);
    const { result } = render();
    await waitFor(() => expect(result.current.saved.entry).not.toBeNull());
    expect(result.current.saved.hasAsked).toBe(true);
  });
});
