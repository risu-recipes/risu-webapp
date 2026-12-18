import type { LogEntry } from "@risu/shared/log";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Logs } from "./logs";

const mocks = vi.hoisted(() => ({ listLogs: vi.fn(), downloadLogs: vi.fn(), toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("../../../api/logs", () => ({ listLogs: mocks.listLogs, downloadLogs: mocks.downloadLogs }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const entry = (overrides: Partial<LogEntry>): LogEntry => ({
  id: 1,
  time: new Date().toISOString(),
  level: "info",
  area: "auth",
  message: "Signed in",
  fields: { userId: "u1", username: "ada", method: "password" },
  ...overrides,
});

const page = (items: LogEntry[], total = items.length) => ({ items, total, page: 1, pageSize: 50 });

const renderLogs = () =>
  render(
    <MemoryRouter>
      <Logs />
    </MemoryRouter>
  );

describe("logs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listLogs.mockResolvedValue(
      page([entry({}), entry({ id: 2, level: "error", area: "http", message: "Unhandled error", fields: { route: "/api/v1/recipes/:id", error: { name: "Error", message: "boom" } } })])
    );
    mocks.downloadLogs.mockResolvedValue(undefined);
  });

  it("lists the entries with level, area and message, and the count", async () => {
    renderLogs();
    expect(await screen.findByRole("button", { name: /Signed in/ })).toBeTruthy();
    const error = screen.getByRole("button", { name: /Unhandled error/ });
    expect(error.textContent).toContain("Error");
    expect(error.textContent).toContain("Requests");
    expect(screen.getByText("2 entries")).toBeTruthy();
    expect(screen.getByText("Passwords, tokens, keys, cookies and email addresses are never logged.")).toBeTruthy();
  });

  it("shows the details of an entry when it is opened", async () => {
    renderLogs();
    fireEvent.click(await screen.findByRole("button", { name: /Signed in/ }));
    expect(await screen.findByText("username")).toBeTruthy();
    expect(screen.getByText("ada")).toBeTruthy();
    expect(screen.getByText("password")).toBeTruthy();
  });

  it("says when an entry has no details", async () => {
    mocks.listLogs.mockResolvedValue(page([entry({ fields: {} })]));
    renderLogs();
    fireEvent.click(await screen.findByRole("button", { name: /Signed in/ }));
    expect(await screen.findByText("No details")).toBeTruthy();
  });

  it("shows the section spinner while the entries load", () => {
    mocks.listLogs.mockReturnValue(new Promise(() => {}));
    renderLogs();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  });

  it("says when nothing matches", async () => {
    mocks.listLogs.mockResolvedValue(page([]));
    renderLogs();
    expect(await screen.findByText("No log entries match these filters")).toBeTruthy();
  });

  it("searches the messages and details", async () => {
    renderLogs();
    await screen.findByRole("button", { name: /Signed in/ });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search messages and details" }), { target: { value: "lockout" } });
    await waitFor(() => expect(mocks.listLogs).toHaveBeenLastCalledWith(expect.objectContaining({ q: "lockout", page: 1 })));
  });

  it("pages through many entries", async () => {
    mocks.listLogs.mockImplementation(({ page }: { page: number }) => Promise.resolve({ items: [entry({ id: page })], total: 120, page, pageSize: 50 }));
    renderLogs();
    expect(await screen.findByText("Page 1 of 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Page 2 of 3")).toBeTruthy();
    expect(mocks.listLogs).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  it("downloads the entries as text", async () => {
    renderLogs();
    await screen.findByRole("button", { name: /Signed in/ });
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "As text (.log)" }));
    await waitFor(() => expect(mocks.downloadLogs).toHaveBeenCalledWith(expect.objectContaining({ from: expect.any(String) as string }), "text"));
  });

  it("tells when the download failed", async () => {
    mocks.downloadLogs.mockRejectedValue(new Error("offline"));
    renderLogs();
    await screen.findByRole("button", { name: /Signed in/ });
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "As JSON lines (.ndjson)" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("offline"));
  });

  it("offers to try again when loading failed", async () => {
    mocks.listLogs.mockRejectedValue(new Error("offline"));
    renderLogs();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
