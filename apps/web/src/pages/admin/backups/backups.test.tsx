import type { Backup } from "@risu/shared/backup";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { Backups } from "./backups";

const mocks = vi.hoisted(() => ({ listBackups: vi.fn(), createBackup: vi.fn(), deleteBackup: vi.fn(), toast: { success: vi.fn(), danger: vi.fn() } }));
vi.mock("../../../api/backups", async (importOriginal) => ({ ...(await importOriginal<object>()), ...mocks }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const manual: Backup = { name: "backup-1.db", kind: "manual", sizeBytes: 212_000_000, createdAt: "2026-12-14T21:40:00.000Z" };
const daily: Backup = { name: "daily-1.db", kind: "daily", sizeBytes: 210_000_000, createdAt: "2026-12-15T03:00:00.000Z" };
const auto: Backup = { name: "pre-migration-1.db", kind: "auto", sizeBytes: 204_000_000, createdAt: "2026-12-02T08:15:00.000Z" };

const renderBackups = () =>
  render(
    <MemoryRouter>
      <Backups />
    </MemoryRouter>
  );

describe("admin backups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listBackups.mockResolvedValue({ backups: [manual, auto, daily], settings: { keep: 5, daily: true, dailyKeep: 7 } });
    mocks.createBackup.mockResolvedValue(manual);
    mocks.deleteBackup.mockResolvedValue(undefined);
  });

  it("lists the backups with size and an AUTO badge", async () => {
    renderBackups();
    expect(await screen.findByText("Manual backup")).toBeTruthy();
    expect(screen.getByText(/212 MB/)).toBeTruthy();
    expect(screen.getAllByText("AUTO")).toHaveLength(2);
    expect(screen.getByText("Daily backup")).toBeTruthy();
  });

  it("shows the automatic backup settings, read-only", async () => {
    renderBackups();
    expect(await screen.findByText("Daily backups: on, the last 7 are kept")).toBeTruthy();
    expect(screen.getByText("Before updates: the last 5 copies are kept")).toBeTruthy();
    expect(screen.getByText(/RISU_STORAGE_BACKUPS_\*/)).toBeTruthy();
  });

  it("says when the daily backup and the copies before updates are off", async () => {
    mocks.listBackups.mockResolvedValue({ backups: [manual], settings: { keep: 0, daily: false, dailyKeep: 7 } });
    renderBackups();
    expect(await screen.findByText("Daily backups: off")).toBeTruthy();
    expect(screen.getByText("Before updates: no copy is made")).toBeTruthy();
  });

  it("makes a backup and shows it busy meanwhile", async () => {
    let finish: () => void = () => {};
    mocks.createBackup.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    renderBackups();
    fireEvent.click(await screen.findByRole("button", { name: "Back up now" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Back up now" }).getAttribute("data-pending")).toBe("true"));
    finish();
    await waitFor(() => expect(mocks.listBackups).toHaveBeenCalledTimes(2));
  });

  it("says when a backup is already running", async () => {
    mocks.createBackup.mockRejectedValue(new ApiRequestError(409, "conflict", "x"));
    renderBackups();
    fireEvent.click(await screen.findByRole("button", { name: "Back up now" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("A backup is already running. Try again in a moment."));
  });

  it("downloads a backup through a plain link, so the browser streams it to disk", async () => {
    renderBackups();
    const link = (await screen.findAllByRole("link", { name: "Download" }))[0]!;
    expect(link.getAttribute("href")).toBe("/api/v1/admin/backups/backup-1.db");
    expect(link.hasAttribute("download")).toBe(true);
  });

  it("deletes a backup after a confirmation", async () => {
    renderBackups();
    fireEvent.click((await screen.findAllByRole("button", { name: "Delete" }))[1]!);
    expect(await screen.findByText("Delete this backup?")).toBeTruthy();
    expect(mocks.deleteBackup).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole("button", { name: "Delete" }).at(-1)!);
    await waitFor(() => expect(mocks.deleteBackup).toHaveBeenCalledWith("pre-migration-1.db"));
  });
});
