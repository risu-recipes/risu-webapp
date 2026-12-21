import type { AdminReportGroup } from "@risu/shared/report";
import type { FC } from "react";
import { deletedUserId } from "@risu/shared/user";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../../i18n/i18n";
import { Reports } from "./reports";

const mocks = vi.hoisted(() => ({ listReports: vi.fn() }));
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

const Where: FC = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
};

const renderReports = (url = "/admin/reports") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Reports />
      <Where />
    </MemoryRouter>
  );

describe("admin reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listReports.mockResolvedValue({ items: [group], total: 1, page: 1, pageSize: 25 });
  });

  it("lists the reported targets with count and reasons", async () => {
    renderReports();
    expect(await screen.findByText("Plum cake")).toBeTruthy();
    expect(screen.getByText("by Mia")).toBeTruthy();
    expect(screen.getByText("Copyright, Spam or advertising")).toBeTruthy();
    expect(screen.getByText(/2 reports/)).toBeTruthy();
  });

  it("links each row to the page of its report", async () => {
    renderReports();
    const row = await screen.findByRole("option", { name: /Plum cake/ });
    expect(row.getAttribute("href")).toBe("/admin/reports/rep2");
  });

  it("shows the resolved tab and keeps it in the URL", async () => {
    renderReports();
    await screen.findByText("Plum cake");
    fireEvent.click(screen.getByRole("radio", { name: "Resolved" }));
    await waitFor(() => expect(mocks.listReports).toHaveBeenLastCalledWith({ status: "closed", page: 1, pageSize: 25 }));
    expect(screen.getByTestId("where").textContent).toBe("/admin/reports?status=resolved");
    fireEvent.click(screen.getByRole("radio", { name: "Open" }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/admin/reports"));
  });

  it("opens on the resolved tab when the URL says so", async () => {
    renderReports("/admin/reports?status=resolved");
    await waitFor(() => expect(mocks.listReports).toHaveBeenCalledWith({ status: "closed", page: 1, pageSize: 25 }));
    expect(screen.getByRole("radio", { name: "Resolved" }).getAttribute("aria-checked")).toBe("true");
  });

  it("says when there is nothing open", async () => {
    mocks.listReports.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 25 });
    renderReports();
    expect(await screen.findByText("No open reports")).toBeTruthy();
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
});
