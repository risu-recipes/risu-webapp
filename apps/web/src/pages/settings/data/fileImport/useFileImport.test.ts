import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { jobOf, previewOf } from "@/test/importFixtures";
import { defaultChoices, isPollRetryable, pollIntervalMs, recipesToImport, useFileImport } from "./useFileImport";

const mocks = vi.hoisted(() => ({ uploadImport: vi.fn(), runImport: vi.fn(), getImport: vi.fn() }));

vi.mock("@/api/imports", () => mocks);

const file = new File(["{}"], "export.zip");

describe("defaultChoices and recipesToImport", () => {
  it("switch on what the file has, except the plan and list, and skip duplicates", () => {
    expect(defaultChoices(previewOf({ offers: { collections: false, history: true, planning: true } }))).toEqual({ collections: false, history: true, planning: false, duplicates: "skip" });
  });

  it("count the recipes the run creates", () => {
    const preview = previewOf();
    expect(recipesToImport(preview, defaultChoices(preview))).toBe(39);
    expect(recipesToImport(preview, { ...defaultChoices(preview), duplicates: "copy" })).toBe(42);
  });
});

describe("isPollRetryable", () => {
  it("asks again after network and server errors only", () => {
    const errors = [0, 408, 429, 500, 503, 400, 401, 404, 410].map((status) => new ApiRequestError(status, undefined, "x"));
    expect(errors.map(isPollRetryable)).toEqual([true, true, true, true, true, false, false, false, false]);
    expect(isPollRetryable(new TypeError("Failed to fetch"))).toBe(true);
  });
});

describe("useFileImport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uploads a file and shows its preview with the default choices", async () => {
    mocks.uploadImport.mockResolvedValue(previewOf({ offers: { collections: false, history: true, planning: false } }));
    const { result } = renderHook(() => useFileImport());
    await act(() => result.current.choose(file));
    expect(mocks.uploadImport).toHaveBeenCalledWith(file, expect.any(AbortSignal));
    expect(result.current.step).toMatchObject({ kind: "preview", file });
    expect(result.current.choices).toEqual({ collections: false, history: true, planning: false, duplicates: "skip" });
  });

  it("refuses a file over the server's limit without uploading it, and takes one exactly at the limit", async () => {
    mocks.uploadImport.mockResolvedValue(previewOf());
    const megabyte = 1024 * 1024;
    const { result } = renderHook(() => useFileImport(1));
    const tooLarge = new File([new Uint8Array(megabyte + 1)], "huge.zip");
    await act(() => result.current.choose(tooLarge));
    expect(result.current.step).toMatchObject({ kind: "refused", file: tooLarge, error: { status: 413, code: "import_too_large" } });
    expect(mocks.uploadImport).not.toHaveBeenCalled();
    await act(() => result.current.choose(new File([new Uint8Array(megabyte)], "fits.zip")));
    expect(result.current.step.kind).toBe("preview");
  });

  it("keeps the reason a file was refused", async () => {
    const error = new ApiRequestError(415, "unsupported_import", "No");
    mocks.uploadImport.mockRejectedValue(error);
    const { result } = renderHook(() => useFileImport());
    await act(() => result.current.choose(file));
    expect(result.current.step).toEqual({ kind: "refused", file, error });
    act(() => result.current.reset());
    expect(result.current.step).toEqual({ kind: "choose" });
  });

  it("runs the import with the choices and asks how far it got until it is done", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.uploadImport.mockResolvedValue(previewOf());
    mocks.runImport.mockResolvedValue(jobOf("running", { progress: { recipes: { done: 0, total: 42 }, pictures: { done: 0, total: 128 } } }));
    mocks.getImport.mockRejectedValueOnce(new ApiRequestError(0, "network", "Offline")).mockResolvedValueOnce(jobOf("running")).mockResolvedValueOnce(jobOf("done"));
    const { result } = renderHook(() => useFileImport());
    await act(() => result.current.choose(file));
    act(() => result.current.setChoices({ ...result.current.choices, duplicates: "copy", planning: true }));
    await act(() => result.current.start());
    expect(mocks.runImport).toHaveBeenCalledWith("imp-1", { collections: true, history: true, planning: true, duplicates: "copy" });
    expect(result.current.step.kind).toBe("running");

    await act(() => vi.advanceTimersByTimeAsync(pollIntervalMs));
    expect(result.current.step.kind).toBe("running");
    await act(() => vi.advanceTimersByTimeAsync(pollIntervalMs));
    expect(result.current.step).toMatchObject({ kind: "running", job: { progress: { recipes: { done: 18 } } } });
    await act(() => vi.advanceTimersByTimeAsync(pollIntervalMs));
    await waitFor(() => expect(result.current.step.kind).toBe("done"));
    expect(mocks.getImport).toHaveBeenCalledTimes(3);
    await act(() => vi.advanceTimersByTimeAsync(pollIntervalMs * 3));
    expect(mocks.getImport).toHaveBeenCalledTimes(3);
  });

  it("ends as failed when the server no longer knows the import, and stops asking", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.uploadImport.mockResolvedValue(previewOf());
    mocks.runImport.mockResolvedValue(jobOf("running"));
    mocks.getImport.mockRejectedValueOnce(new ApiRequestError(503, undefined, "Busy")).mockRejectedValue(new ApiRequestError(404, "not_found", "Not found"));
    const { result } = renderHook(() => useFileImport());
    await act(() => result.current.choose(file));
    await act(() => result.current.start());

    await act(() => vi.advanceTimersByTimeAsync(pollIntervalMs));
    expect(result.current.step.kind).toBe("running");
    await act(() => vi.advanceTimersByTimeAsync(pollIntervalMs));
    await waitFor(() => expect(result.current.step).toMatchObject({ kind: "done", job: { id: "imp-1", state: "failed" } }));
    await act(() => vi.advanceTimersByTimeAsync(pollIntervalMs * 3));
    expect(mocks.getImport).toHaveBeenCalledTimes(2);
  });

  it("stops asking when the page closes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.uploadImport.mockResolvedValue(previewOf());
    mocks.runImport.mockResolvedValue(jobOf("running"));
    const { result, unmount } = renderHook(() => useFileImport());
    await act(() => result.current.choose(file));
    await act(() => result.current.start());
    unmount();
    await vi.advanceTimersByTimeAsync(pollIntervalMs * 3);
    expect(mocks.getImport).not.toHaveBeenCalled();
  });
});
