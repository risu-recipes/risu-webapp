import type { Backup, BackupSettings } from "@risu/shared/backup";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { renderWithProviders } from "@/test/renderWithProviders";
import { Backups } from "./backups";

const mocks = vi.hoisted(() => ({
  listBackups: vi.fn(),
  createBackup: vi.fn(),
  deleteBackup: vi.fn(),
  restoreBackup: vi.fn(),
  updateBackupSettings: vi.fn(),
  saveUrl: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));
vi.mock("@/api/backups", async (importOriginal) => ({ ...(await importOriginal<object>()), ...mocks }));
vi.mock("@/utils/download/saveUrl", () => ({ saveUrl: mocks.saveUrl }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const manual: Backup = { name: "backup-1.db", kind: "manual", version: "1.2.0", sizeBytes: 212_000_000, createdAt: "2026-12-14T21:40:00.000Z" };
const scheduled: Backup = { name: "scheduled-1.db", kind: "scheduled", version: "1.2.0", sizeBytes: 210_000_000, createdAt: "2026-12-15T03:00:00.000Z" };
const auto: Backup = { name: "pre-migration-1.db", kind: "auto", version: null, sizeBytes: 204_000_000, createdAt: "2026-12-02T08:15:00.000Z" };
const settings: BackupSettings = { scheduled: true, schedule: { every: "day", time: "03:00" }, scheduledKeep: 7, beforeUpdate: true, updateKeep: 5 };

const renderBackups = () => renderWithProviders(<Backups />);

/** Opens the ⋯ of a backup and picks one of its rows */
async function choose(kind: string, action: RegExp) {
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`Options for ${kind}`) }));
  fireEvent.click(await screen.findByRole("option", { name: action }));
}

describe("admin backups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listBackups.mockResolvedValue({ backups: [manual, auto, scheduled], settings, timeZone: "Europe/Berlin" });
    mocks.createBackup.mockResolvedValue(manual);
    mocks.deleteBackup.mockResolvedValue(undefined);
    mocks.restoreBackup.mockResolvedValue(undefined);
    mocks.updateBackupSettings.mockImplementation(async (patch: Partial<BackupSettings>) => ({ settings: { ...settings, ...patch }, timeZone: "Europe/Berlin" }));
  });

  it("lists the backups with size, version and an AUTO badge", async () => {
    renderBackups();
    expect(await screen.findByText("Manual backup")).toBeTruthy();
    expect(screen.getByText(/212 MB · v1\.2\.0$/)).toBeTruthy();
    expect(screen.getByText(/204 MB$/)).toBeTruthy();
    expect(screen.getAllByText("AUTO")).toHaveLength(2);
    expect(screen.getByText("Scheduled backup")).toBeTruthy();
  });

  it("makes a backup, shows it busy meanwhile and loads the list again", async () => {
    let finish: () => void = () => {};
    mocks.createBackup.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    renderBackups();
    fireEvent.click(await screen.findByRole("button", { name: "Back up now" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Back up now" }).getAttribute("data-pending")).toBe("true"));
    finish();
    await waitFor(() => expect(mocks.listBackups).toHaveBeenCalledTimes(2));
    expect(mocks.toast.success).toHaveBeenCalledWith("Backup created");
  });

  it("says when a backup is already running", async () => {
    mocks.createBackup.mockRejectedValue(new ApiRequestError(409, "conflict", "x"));
    renderBackups();
    fireEvent.click(await screen.findByRole("button", { name: "Back up now" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("A backup is already running. Try again in a moment."));
  });

  it("has the browser download a backup itself, so it streams to disk", async () => {
    renderBackups();
    await choose("Manual backup", /Download/);
    expect(mocks.saveUrl).toHaveBeenCalledWith("/api/v1/admin/backups/backup-1.db", "backup-1.db");
  });

  it("deletes a backup after a confirmation", async () => {
    renderBackups();
    await choose("Before an update", /Delete backup/);
    const dialog = await screen.findByRole("alertdialog");
    expect(mocks.deleteBackup).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.deleteBackup).toHaveBeenCalledWith("pre-migration-1.db"));
  });
});

describe("the list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("shows the newest ten of many until asked for all, so the settings stay near", async () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ ...scheduled, name: `scheduled-${index}.db` }));
    mocks.listBackups.mockResolvedValue({ backups: many, settings, timeZone: "Europe/Berlin" });
    renderBackups();
    expect(await screen.findAllByText("Scheduled backup")).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Show all 12 backups" }));
    expect(screen.getAllByText("Scheduled backup")).toHaveLength(12);
  });

  it("loads again when a backup is gone already", async () => {
    mocks.listBackups.mockResolvedValue({ backups: [manual], settings, timeZone: "Europe/Berlin" });
    mocks.deleteBackup.mockRejectedValue(new ApiRequestError(404, "not_found", "x"));
    renderBackups();
    await choose("Manual backup", /Delete backup/);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.listBackups).toHaveBeenCalledTimes(2));
    expect(mocks.toast.danger).toHaveBeenCalledWith("This does not exist anymore. Reload and try again.");
  });

  it("works in a browser that does not know the server's time zone", async () => {
    mocks.listBackups.mockResolvedValue({ backups: [manual], settings, timeZone: "Mars/Olympus" });
    renderBackups();
    expect(await screen.findByText("Daily at 03:00")).toBeTruthy();
    expect(screen.queryByText(/Next:/)).toBeNull();
  });
});

describe("restoring a backup", () => {
  const confirm = async () => {
    await choose("Manual backup", /Restore/);
    const dialog = await screen.findByRole("alertdialog");
    const button = within(dialog).getByRole("button", { name: "Restore" });
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "restore" } });
    fireEvent.click(button);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listBackups.mockResolvedValue({ backups: [manual], settings, timeZone: "Europe/Berlin" });
  });

  it("wants the word typed, then waits for the server to come back", async () => {
    mocks.restoreBackup.mockResolvedValue(undefined);
    renderBackups();
    await confirm();
    expect(await screen.findByRole("heading", { name: "Restoring the backup" })).toBeTruthy();
    expect(mocks.restoreBackup).toHaveBeenCalledWith("backup-1.db");
  });

  it.each([[0, "network"], [504, undefined]])("waits as well when the answer got lost (%i), as the server may go on", async (status, code) => {
    mocks.restoreBackup.mockRejectedValue(new ApiRequestError(status, code, "x"));
    renderBackups();
    await confirm();
    expect(await screen.findByRole("heading", { name: "Restoring the backup" })).toBeTruthy();
    expect(mocks.toast.danger).not.toHaveBeenCalled();
  });

  it("lets nothing else be done while it is asked for", async () => {
    mocks.restoreBackup.mockReturnValue(new Promise(() => {}));
    renderBackups();
    await confirm();
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" }).hasAttribute("disabled")).toBe(true));
    expect(screen.getByRole("button", { name: "Back up now", hidden: true }).hasAttribute("disabled")).toBe(true);
  });

  it("stays on the page and says why it did not work", async () => {
    mocks.restoreBackup.mockRejectedValue(new ApiRequestError(422, "backup_newer", "x"));
    renderBackups();
    await confirm();
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("This backup is from a newer version of Risu. Update first, then restore it."));
    expect(screen.queryByText("Restoring the backup")).toBeNull();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
});

describe("automatic backups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listBackups.mockResolvedValue({ backups: [], settings, timeZone: "Europe/Berlin" });
    mocks.updateBackupSettings.mockImplementation(async (patch: Partial<BackupSettings>) => ({ settings: { ...settings, ...patch }, timeZone: "Europe/Berlin" }));
  });

  it("shows the schedule, how many are kept and how far back they go", async () => {
    renderBackups();
    expect(await screen.findByText("Daily at 03:00")).toBeTruthy();
    expect(screen.getByText("About 7 days back")).toBeTruthy();
    expect(screen.getByText(/^Next: (today|tomorrow), 03:00/)).toBeTruthy();
  });

  it("saves a switch at once and hides what does not apply then", async () => {
    renderBackups();
    fireEvent.click(await screen.findByRole("switch", { name: /Scheduled backups/ }));
    expect(mocks.updateBackupSettings).toHaveBeenCalledWith({ scheduled: false });
    await waitFor(() => expect(screen.queryByText("Daily at 03:00")).toBeNull());
    expect(screen.queryByText("Backups to keep", { selector: "p" })).toBeNull();
    expect(screen.getByText("Copies to keep", { selector: "p" })).toBeTruthy();
  });

  it("goes back to the saved setting when it could not be saved", async () => {
    mocks.updateBackupSettings.mockRejectedValue(new ApiRequestError(500, "internal", "x"));
    renderBackups();
    fireEvent.click(await screen.findByRole("switch", { name: /Before an update/ }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
    expect((screen.getByRole("switch", { name: /Before an update/ }) as HTMLInputElement).checked).toBe(true);
  });

  it("changes how many are kept", async () => {
    renderBackups();
    const group = (await screen.findByText("Copies to keep", { selector: "p" })).closest(".list-row") as HTMLElement;
    fireEvent.click(within(group).getByRole("button", { name: /Increase/ }));
    await waitFor(() => expect(mocks.updateBackupSettings).toHaveBeenCalledWith({ updateKeep: 6 }));
  });

  it("sends changes made while one is saved after it, together, and keeps what is shown", async () => {
    const answers: (() => void)[] = [];
    let server = settings;
    mocks.updateBackupSettings.mockImplementation((patch: Partial<BackupSettings>) => new Promise((resolve) => {
      answers.push(() => {
        server = { ...server, ...patch };
        resolve({ settings: server, timeZone: "Europe/Berlin" });
      });
    }));
    renderBackups();
    const group = (await screen.findByText("Copies to keep", { selector: "p" })).closest(".list-row") as HTMLElement;
    const more = () => fireEvent.click(within(group).getByRole("button", { name: /Increase/ }));
    const shown = () => (within(group).getByRole("textbox") as HTMLInputElement).value;
    more();
    more();
    more();
    fireEvent.click(screen.getByRole("switch", { name: /Scheduled backups/ }));
    expect(shown()).toBe("8");
    await act(async () => answers[0]!());
    expect(shown()).toBe("8");
    await waitFor(() => expect(answers).toHaveLength(2));
    await act(async () => answers[1]!());
    expect(mocks.updateBackupSettings.mock.calls).toEqual([[{ updateKeep: 6 }], [{ updateKeep: 8, scheduled: false }]]);
    expect(shown()).toBe("8");
  });

  it("sends the changes that wait also after one that failed", async () => {
    let fail = () => {};
    mocks.updateBackupSettings.mockImplementationOnce(() => new Promise((_, reject) => (fail = () => reject(new ApiRequestError(500, "internal", "x")))));
    renderBackups();
    const group = (await screen.findByText("Copies to keep", { selector: "p" })).closest(".list-row") as HTMLElement;
    fireEvent.click(within(group).getByRole("button", { name: /Increase/ }));
    fireEvent.click(screen.getByRole("switch", { name: /Scheduled backups/ }));
    await act(async () => fail());
    await waitFor(() => expect(mocks.updateBackupSettings.mock.calls).toEqual([[{ updateKeep: 6 }], [{ scheduled: false }]]));
    expect((within(group).getByRole("textbox") as HTMLInputElement).value).toBe("5");
    expect((screen.getByRole("switch", { name: /Scheduled backups/ }) as HTMLInputElement).checked).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalledTimes(1);
  });

  it("does not go back to the settings of a list that was asked for before the change", async () => {
    renderBackups();
    const group = (await screen.findByText("Copies to keep", { selector: "p" })).closest(".list-row") as HTMLElement;
    const shown = () => (within(group).getByRole("textbox") as HTMLInputElement).value;
    let answer = () => {};
    mocks.listBackups.mockReturnValueOnce(new Promise((resolve) => (answer = () => resolve({ backups: [manual], settings, timeZone: "Europe/Berlin" }))));
    fireEvent.click(screen.getByRole("button", { name: "Back up now" }));
    await waitFor(() => expect(mocks.listBackups).toHaveBeenCalledTimes(2));
    fireEvent.click(within(group).getByRole("button", { name: /Increase/ }));
    await waitFor(() => expect(mocks.updateBackupSettings).toHaveBeenCalledTimes(1));
    await act(async () => answer());
    await waitFor(() => expect(screen.queryByText("Scheduled backup")).toBeNull());
    expect(shown()).toBe("6");
  });

  it("leaves a sheet open that was opened again while the last one was still saving", async () => {
    let answer = () => {};
    mocks.updateBackupSettings.mockReturnValueOnce(new Promise((resolve) => (answer = () => resolve({ settings, timeZone: "Europe/Berlin" }))));
    renderBackups();
    fireEvent.click(await screen.findByRole("option", { name: /Schedule/ }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateBackupSettings).toHaveBeenCalledTimes(1));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("option", { name: /Schedule/ }));
    await screen.findByRole("dialog");
    await act(async () => answer());
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("changes the schedule in its sheet, which says what it means", async () => {
    renderBackups();
    fireEvent.click(await screen.findByRole("option", { name: /Schedule/ }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("Every day at 03:00")).toBeTruthy();
    expect(within(sheet).getByText(/time zone of the server/)).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("radio", { name: "Weekly" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Thu" }));
    expect(within(sheet).getByText("Every Monday and Thursday at 03:00")).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateBackupSettings).toHaveBeenCalledWith({ schedule: { every: "week", weekdays: [1, 4], time: "03:00" } }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("Mon and Thu, 03:00")).toBeTruthy();
  });

  it("cannot save a schedule without a day", async () => {
    renderBackups();
    fireEvent.click(await screen.findByRole("option", { name: /Schedule/ }));
    const sheet = await screen.findByRole("dialog");
    fireEvent.click(within(sheet).getByRole("radio", { name: "Weekly" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Mon" }));
    expect(within(sheet).getByText("Choose at least one day")).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: "Save" }).hasAttribute("disabled")).toBe(true);
  });
});
