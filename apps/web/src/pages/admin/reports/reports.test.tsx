import type { AdminReportDetail, AdminReportGroup } from "@risu/shared/report";
import { deletedUserId } from "@risu/shared/user";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { i18n } from "../../../i18n/i18n";
import { Reports } from "./reports";

const mocks = vi.hoisted(() => ({ listReports: vi.fn(), getReport: vi.fn(), actOnReport: vi.fn() }));
vi.mock("../../../api/adminReports", () => mocks);

const group: AdminReportGroup = {
  id: "rep2",
  targetType: "recipe",
  targetId: "recipe1",
  title: "Plum cake",
  owner: { id: "u1", username: "mia", displayName: "Mia" },
  available: true,
  status: "open",
  count: 2,
  reasons: ["copyright", "spam"],
  latestAt: "2026-12-14T09:14:00.000Z",
};

const detail: AdminReportDetail = {
  ...group,
  reports: [
    { id: "rep2", reporter: { id: "u2", username: "leo", displayName: "Leo" }, reason: "copyright", note: "Copied from a cookbook", status: "open", createdAt: "2026-12-14T09:14:00.000Z" },
    { id: "rep1", reporter: null, reason: "spam", note: null, status: "open", createdAt: "2026-12-13T09:14:00.000Z" },
  ],
  resolution: null,
  resolutionNote: null,
  resolvedBy: null,
  resolvedAt: null,
};

const renderReports = () =>
  render(
    <MemoryRouter>
      <Reports />
    </MemoryRouter>
  );

describe("admin reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listReports.mockResolvedValue({ items: [group], total: 1, page: 1, pageSize: 25 });
    mocks.getReport.mockResolvedValue(detail);
    mocks.actOnReport.mockResolvedValue({ ...detail, status: "resolved" });
  });

  it("lists the reported targets with count and reasons", async () => {
    renderReports();
    expect(await screen.findByText("Plum cake")).toBeTruthy();
    expect(screen.getByText("by Mia")).toBeTruthy();
    expect(screen.getByText("Copyright, Spam or advertising")).toBeTruthy();
    expect(screen.getByText(/2 reports/)).toBeTruthy();
  });

  it("shows the resolved tab", async () => {
    renderReports();
    await screen.findByText("Plum cake");
    fireEvent.click(screen.getByRole("radio", { name: "Resolved" }));
    await waitFor(() => expect(mocks.listReports).toHaveBeenLastCalledWith({ status: "closed", page: 1, pageSize: 25 }));
  });

  it("says when there is nothing open", async () => {
    mocks.listReports.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 25 });
    renderReports();
    expect(await screen.findByText("No open reports")).toBeTruthy();
  });

  it("opens the individual reports", async () => {
    renderReports();
    fireEvent.click(await screen.findByRole("option", { name: /Plum cake/ }));
    expect(await screen.findByText("Copied from a cookbook")).toBeTruthy();
    expect(screen.getByText(/Leo/)).toBeTruthy();
    expect(screen.getByText(/Deleted user/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open recipe" }).getAttribute("href")).toBe("/recipe/recipe1");
  });

  it("links a reported user to the profile", async () => {
    const user = { ...group, targetType: "user" as const, targetId: "u7", title: "Spam Sam", owner: { id: "u7", username: "spam-sam", displayName: "Spam Sam" } };
    mocks.listReports.mockResolvedValue({ items: [user], total: 1, page: 1, pageSize: 25 });
    mocks.getReport.mockResolvedValue({ ...detail, ...user });
    renderReports();
    fireEvent.click(await screen.findByRole("option", { name: /Spam Sam/ }));
    expect((await screen.findByRole("link", { name: "Open profile" })).getAttribute("href")).toBe("/u/spam-sam");
  });

  it("links a reported collection to its page", async () => {
    const collection = { ...group, targetType: "collection" as const, targetId: "c7", title: "Summer salads" };
    mocks.listReports.mockResolvedValue({ items: [collection], total: 1, page: 1, pageSize: 25 });
    mocks.getReport.mockResolvedValue({ ...detail, ...collection });
    renderReports();
    fireEvent.click(await screen.findByRole("option", { name: /Summer salads/ }));
    expect((await screen.findByRole("link", { name: "Open collection" })).getAttribute("href")).toBe("/collections/c7");
  });

  it("names an owner whose account is gone, and such a reported user, in the app language", async () => {
    const gone = { id: deletedUserId, username: "deleted-user", displayName: "Deleted user" };
    const user = { ...group, id: "rep3", targetType: "user" as const, targetId: "u7", title: "Deleted user", owner: gone, available: false };
    mocks.listReports.mockResolvedValue({ items: [{ ...group, owner: gone }, user], total: 2, page: 1, pageSize: 25 });
    await i18n.changeLanguage("de");
    try {
      renderReports();
      expect(await screen.findByText("Plum cake")).toBeTruthy();
      expect(screen.getAllByText("von Gelöschter Nutzer")).toHaveLength(2);
      expect(screen.getByText("Gelöschter Nutzer")).toBeTruthy();
      expect(screen.queryByText(/Deleted user/)).toBeNull();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("asks to confirm, sends the note and reloads", async () => {
    renderReports();
    fireEvent.click(await screen.findByRole("option", { name: /Plum cake/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Make private" }));
    expect(await screen.findByText("Make this private?")).toBeTruthy();
    expect(mocks.actOnReport).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "Copied" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Make private" }).at(-1)!);
    await waitFor(() => expect(mocks.actOnReport).toHaveBeenCalledWith("rep2", "make-private", "Copied"));
    await waitFor(() => expect(mocks.listReports).toHaveBeenCalledTimes(2));
  });

  it("loads the list and the sheet again when an action fails", async () => {
    mocks.actOnReport.mockRejectedValue(new ApiRequestError(409, "conflict", "Already closed"));
    renderReports();
    fireEvent.click(await screen.findByRole("option", { name: /Plum cake/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Make private" }));
    mocks.getReport.mockResolvedValue({ ...detail, status: "resolved", resolution: "dismissed" });
    fireEvent.click(screen.getAllByRole("button", { name: "Make private" }).at(-1)!);
    await waitFor(() => expect(mocks.listReports).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mocks.getReport).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Make private" })).toBeNull());
  });

  it("offers to try again when the reports of a group do not load", async () => {
    mocks.getReport.mockRejectedValueOnce(new Error("offline"));
    renderReports();
    fireEvent.click(await screen.findByRole("option", { name: /Plum cake/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Copied from a cookbook")).toBeTruthy();
  });

  it("offers no actions on a resolved group", async () => {
    mocks.listReports.mockResolvedValue({ items: [{ ...group, status: "resolved" }], total: 1, page: 1, pageSize: 25 });
    mocks.getReport.mockResolvedValue({ ...detail, status: "resolved", resolution: "made_private" });
    renderReports();
    fireEvent.click(await screen.findByRole("option", { name: /Plum cake/ }));
    expect(await screen.findByText("Made private")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Suspend owner" })).toBeNull();
  });
});
