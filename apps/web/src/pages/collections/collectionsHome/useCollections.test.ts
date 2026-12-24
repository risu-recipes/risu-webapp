import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCollection } from "../collection/useCollection";
import { useCollections } from "./useCollections";

const mocks = vi.hoisted(() => ({ listCollections: vi.fn(), getCollection: vi.fn(), live: { collections: 0, recipes: 0 } }));

vi.mock("@/api/collections", () => ({ listCollections: mocks.listCollections, getCollection: mocks.getCollection }));
vi.mock("@/contexts/liveContext", () => ({ useLive: () => mocks.live }));

describe("collections kept up to date live", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.live = { collections: 0, recipes: 0 };
    mocks.listCollections.mockResolvedValue([]);
    mocks.getCollection.mockResolvedValue({ id: "c1" });
  });

  it("loads the list again when a collection changed elsewhere", async () => {
    const { rerender } = renderHook(() => useCollections());
    await waitFor(() => expect(mocks.listCollections).toHaveBeenCalledTimes(1));
    mocks.live = { ...mocks.live, collections: 1 };
    rerender();
    await waitFor(() => expect(mocks.listCollections).toHaveBeenCalledTimes(2));
  });

  it("loads one collection again when it or a recipe changed elsewhere", async () => {
    const { rerender } = renderHook(() => useCollection("c1"));
    await waitFor(() => expect(mocks.getCollection).toHaveBeenCalledTimes(1));
    mocks.live = { ...mocks.live, collections: 1 };
    rerender();
    await waitFor(() => expect(mocks.getCollection).toHaveBeenCalledTimes(2));
    mocks.live = { ...mocks.live, recipes: 1 };
    rerender();
    await waitFor(() => expect(mocks.getCollection).toHaveBeenCalledTimes(3));
  });
});
