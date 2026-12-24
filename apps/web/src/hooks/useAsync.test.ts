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

  it("hands out the same functions on every render", async () => {
    const load = vi.fn().mockResolvedValue("data");
    const { result, rerender } = renderHook(() => useAsync(load));
    const { retry, reload } = result.current;
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    rerender();
    expect(result.current.retry).toBe(retry);
    expect(result.current.reload).toBe(reload);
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

  it("keeps showing the data on reload, and hands the refresh key of the caller to the load", async () => {
    let resolveSecond: (value: string) => void = () => {};
    const load = vi
      .fn()
      .mockResolvedValueOnce("first")
      .mockImplementationOnce(() => new Promise<string>((resolve) => (resolveSecond = resolve)));
    const { result } = renderHook(() => useAsync(load, 7));
    await waitFor(() => expect(result.current.data).toBe("first"));

    act(() => result.current.reload());
    expect(load.mock.calls).toEqual([[7], [7]]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.data).toBe("first");
    await act(async () => resolveSecond("second"));
    expect(result.current.data).toBe("second");
  });

  it("loads once for a reload together with a changed refresh key", async () => {
    const load = vi.fn().mockResolvedValue("data");
    const { result, rerender } = renderHook(({ key }) => useAsync(load, key), { initialProps: { key: 0 } });
    await waitFor(() => expect(result.current.data).toBe("data"));

    act(() => {
      result.current.reload();
      rerender({ key: 1 });
    });
    await act(async () => {});
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("ignores the first of two reloads when its answer comes last", async () => {
    const answers: ((value: string) => void)[] = [];
    const load = vi.fn(() => new Promise<string>((resolve) => answers.push(resolve)));
    const { result } = renderHook(() => useAsync(load));
    await act(async () => answers[0]("first"));

    act(() => result.current.reload());
    act(() => result.current.reload());
    await act(async () => answers[2]("newest"));
    await act(async () => answers[1]("late"));
    expect(result.current.data).toBe("newest");
  });

  it("keeps the data when a reload fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const load = vi.fn().mockResolvedValueOnce("first").mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce("third");
    const { result } = renderHook(() => useAsync(load));
    await waitFor(() => expect(result.current.data).toBe("first"));

    act(() => result.current.reload());
    await act(async () => {});
    expect(result.current).toMatchObject({ data: "first", error: undefined, isLoading: false });
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toBe("third"));
  });

  it("replaces an error with the data when a reload works", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce("data");
    const { result } = renderHook(() => useAsync(load));
    await waitFor(() => expect(result.current.error).toBeDefined());

    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toBe("data"));
    expect(result.current.error).toBeUndefined();
  });

  it("drops the data on retry, also after a reload", async () => {
    const load = vi.fn().mockResolvedValueOnce("first").mockResolvedValueOnce("second").mockImplementation(() => new Promise(() => {}));
    const { result } = renderHook(() => useAsync(load));
    await waitFor(() => expect(result.current.data).toBe("first"));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toBe("second"));

    act(() => result.current.retry());
    expect(result.current).toMatchObject({ data: undefined, isLoading: true });
  });
});
