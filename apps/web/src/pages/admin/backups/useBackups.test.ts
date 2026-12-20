import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { useBackups } from "./useBackups";

const mocks = vi.hoisted(() => ({ listBackups: vi.fn(), createBackup: vi.fn(), deleteBackup: vi.fn(), success: vi.fn(), danger: vi.fn() }));
vi.mock("../../../api/backups", () => ({ listBackups: mocks.listBackups, createBackup: mocks.createBackup, deleteBackup: mocks.deleteBackup }));
vi.mock("@heroui/react", () => ({ toast: { success: mocks.success, danger: mocks.danger } }));

describe("useBackups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listBackups.mockResolvedValue({ backups: [], settings: { keep: 5, daily: true, dailyKeep: 7 } });
  });

  it("makes a backup and reloads the list", async () => {
    mocks.createBackup.mockResolvedValue({});
    const { result } = renderHook(() => useBackups());
    await waitFor(() => expect(result.current.backups).toBeDefined());
    await act(() => result.current.create());
    expect(mocks.success).toHaveBeenCalledWith("Backup created");
    await waitFor(() => expect(mocks.listBackups).toHaveBeenCalledTimes(2));
  });

  it("tells a backup that is already running", async () => {
    mocks.createBackup.mockRejectedValue(new ApiRequestError(409, "conflict", "x"));
    const { result } = renderHook(() => useBackups());
    await act(() => result.current.create());
    expect(mocks.danger).toHaveBeenCalledWith("A backup is already running. Try again in a moment.");
    expect(result.current.isCreating).toBe(false);
  });

  it("tells when too many backups were asked for", async () => {
    mocks.createBackup.mockRejectedValue(new ApiRequestError(429, "rate_limited", "x"));
    const { result } = renderHook(() => useBackups());
    await act(() => result.current.create());
    expect(mocks.danger).toHaveBeenCalledWith("Too many backups in a short time. Try again later.");
  });

  it("deletes a backup and reloads the list", async () => {
    mocks.deleteBackup.mockResolvedValue(undefined);
    const { result } = renderHook(() => useBackups());
    await waitFor(() => expect(result.current.backups).toBeDefined());
    await act(() => result.current.remove("backup-1.db"));
    expect(mocks.deleteBackup).toHaveBeenCalledWith("backup-1.db");
    await waitFor(() => expect(mocks.listBackups).toHaveBeenCalledTimes(2));
  });
});
