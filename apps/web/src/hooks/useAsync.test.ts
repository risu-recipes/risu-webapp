import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api/client";
import { useAsync } from "./useAsync";

describe("useAsync", () => {
  it("loads the data", async () => {
    const load = vi.fn().mockResolvedValue("data");
    const { result } = renderHook(() => useAsync(load));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toBe("data");
    expect(result.current.error).toBeUndefined();
  });

  it("hands out the same retry function on every render", async () => {
    const load = vi.fn().mockResolvedValue("data");
    const { result, rerender } = renderHook(() => useAsync(load));
    const { retry } = result.current;
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    rerender();
    expect(result.current.retry).toBe(retry);
  });

  it("reports an error and loads again on retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error("failed"))
      .mockResolvedValue("data");
    const { result } = renderHook(() => useAsync(load));
    await waitFor(() => expect(result.current.error).toBeDefined());
    act(() => result.current.retry());
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.data).toBe("data"));
    expect(result.current.error).toBeUndefined();
  });

  it("ignores the response of an outdated load", async () => {
    let resolveFirst: (value: string) => void = () => {};
    const first = () => new Promise<string>((resolve) => (resolveFirst = resolve));
    const second = () => Promise.resolve("second");
    const { result, rerender } = renderHook(({ load }) => useAsync(load), {
      initialProps: { load: first },
    });
    rerender({ load: second });
    await waitFor(() => expect(result.current.data).toBe("second"));
    await act(async () => resolveFirst("first"));
    expect(result.current.data).toBe("second");
  });

  it("keeps showing the data while a changed refresh key loads again", async () => {
    let resolveSecond: (value: string) => void = () => {};
    const load = vi
      .fn()
      .mockResolvedValueOnce("first")
      .mockImplementationOnce(() => new Promise<string>((resolve) => (resolveSecond = resolve)));
    const { result, rerender } = renderHook(({ key }) => useAsync(load, key), { initialProps: { key: 0 } });
    await waitFor(() => expect(result.current.data).toBe("first"));

    rerender({ key: 1 });
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.data).toBe("first");
    await act(async () => resolveSecond("second"));
    expect(result.current.data).toBe("second");
  });

  it("keeps the data when loading again for a changed refresh key fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const load = vi.fn().mockResolvedValueOnce("first").mockRejectedValueOnce(new Error("offline"));
    const { result, rerender } = renderHook(({ key }) => useAsync(load, key), { initialProps: { key: 0 } });
    await waitFor(() => expect(result.current.data).toBe("first"));

    rerender({ key: 1 });
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(result.current.data).toBe("first");
    expect(result.current.error).toBeUndefined();
    expect(result.current.isLoading).toBe(false);
  });

  it("shows the error when loading again answers that the data is gone", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const gone = new ApiRequestError(404, "not_found", "Not found");
    const load = vi.fn().mockResolvedValueOnce("first").mockRejectedValueOnce(gone);
    const { result, rerender } = renderHook(({ key }) => useAsync(load, key), { initialProps: { key: 0 } });
    await waitFor(() => expect(result.current.data).toBe("first"));

    rerender({ key: 1 });
    await waitFor(() => expect(result.current.error).toBe(gone));
    expect(result.current.data).toBeUndefined();
  });
});
