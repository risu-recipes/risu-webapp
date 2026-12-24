import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { sharedRequest } from "./sharedRequest";

describe("sharedRequest", () => {
  it("asks once for a key, also after the answer, and again for another one", async () => {
    const request = vi.fn(async () => "answer");
    const shared = sharedRequest<number, string>(request);
    const first = shared.load(1);
    expect(shared.load(1)).toBe(first);
    await expect(first).resolves.toBe("answer");
    expect(shared.load(1)).toBe(first);
    expect(request).toHaveBeenCalledTimes(1);
    void shared.load(2);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does not keep a failure", async () => {
    const shared = sharedRequest(vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("answer"));
    await expect(shared.load(1)).rejects.toThrow("offline");
    await expect(shared.load(1)).resolves.toBe("answer");
  });

  it("keeps the newer request when an older one fails late", async () => {
    let failFirst: (error: Error) => void = () => {};
    const request = vi.fn()
      .mockImplementationOnce(() => new Promise((_, reject) => (failFirst = reject)))
      .mockResolvedValue("answer");
    const shared = sharedRequest<number, string>(request);
    const first = shared.load(1);
    const second = shared.load(2);
    failFirst(new Error("offline"));
    await expect(first).rejects.toThrow("offline");
    expect(shared.load(2)).toBe(second);
  });

  it("asks again after a refresh, and not for a stored answer", async () => {
    const request = vi.fn(async () => "loaded");
    const shared = sharedRequest<string, string>(request);
    await shared.load("u1");
    shared.refresh();
    await shared.load("u1");
    expect(request).toHaveBeenCalledTimes(2);
    shared.store("u1", "saved");
    await expect(shared.load("u1")).resolves.toBe("saved");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("tells the hooks that follow it of a stored answer and a refresh", () => {
    const shared = sharedRequest<string, string>(async () => "loaded");
    const { result } = renderHook(() => shared.useChanges());
    const before = result.current;
    act(() => shared.store("u1", "saved"));
    act(() => shared.refresh());
    expect(result.current).toBe(before + 2);
  });
});
