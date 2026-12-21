import type { AdminReportDetail, AdminReportGroup } from "@risu/shared/report";
import type { FC } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { ReportPage } from "./reportPage";

const mocks = vi.hoisted(() => ({ getReport: vi.fn(), actOnReport: vi.fn() }));
vi.mock("../../../../api/adminReports", () => mocks);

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

const Where: FC = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
};

const renderPage = (entries = ["/admin/reports?status=open", "/admin/reports/rep2"]) =>
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routes>
        <Route path="/admin/reports/:id" element={<ReportPage />} />
        <Route path="/admin/reports" element={<p>The list</p>} />
      </Routes>
      <Where />
    </MemoryRouter>
  );

describe("admin report page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getReport.mockResolvedValue(detail);
    mocks.actOnReport.mockResolvedValue({ ...detail, status: "resolved" });
  });

  it("shows a skeleton in the shape of the page while it loads", async () => {
    mocks.getReport.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("heading", { name: "Report" })).toBeTruthy();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
  });

  it("shows the target and its entries", async () => {
    renderPage();
    expect(await screen.findByText("Plum cake")).toBeTruthy();
    expect(screen.getByText("Recipe · by Mia · public")).toBeTruthy();
    expect(screen.getByText("2 reports")).toBeTruthy();
    expect(screen.getByText("Copied from a cookbook")).toBeTruthy();
    expect(screen.getByText(/Leo/)).toBeTruthy();
    expect(screen.getByText(/Deleted user/)).toBeTruthy();
    expect(screen.getByText("Actions")).toBeTruthy();
    expect(mocks.getReport).toHaveBeenCalledWith("rep2");
  });

  it("opens the target in the same tab and returns to the report on back", async () => {
    renderPage();
    const link = await screen.findByRole("link", { name: "Open recipe" });
    expect(link.getAttribute("href")).toBe("/recipe/recipe1");
    expect(link.getAttribute("target")).toBeNull();
  });

  it("links a reported user to the profile", async () => {
    mocks.getReport.mockResolvedValue({ ...detail, targetType: "user", targetId: "u7", title: "Spam Sam", owner: { id: "u7", username: "spam-sam", displayName: "Spam Sam" } });
    renderPage();
    expect((await screen.findByRole("link", { name: "Open profile" })).getAttribute("href")).toBe("/u/spam-sam");
    expect(screen.getByText("User")).toBeTruthy();
  });

  it("links a reported collection to its page", async () => {
    mocks.getReport.mockResolvedValue({ ...detail, targetType: "collection", targetId: "c7", title: "Summer salads" });
    renderPage();
    expect((await screen.findByRole("link", { name: "Open collection" })).getAttribute("href")).toBe("/collections/c7");
  });

  it("offers no link to a target that is not available", async () => {
    mocks.getReport.mockResolvedValue({ ...detail, available: false });
    renderPage();
    expect(await screen.findByText("Recipe · by Mia · not available")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Open recipe" })).toBeNull();
  });

  it("asks to confirm, sends the note and goes back to the list", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Make private" }));
    expect(await screen.findByText("Make this private?")).toBeTruthy();
    expect(mocks.actOnReport).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "Copied" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Make private" }).at(-1)!);
    await waitFor(() => expect(mocks.actOnReport).toHaveBeenCalledWith("rep2", "make-private", "Copied"));
    expect(await screen.findByText("The list")).toBeTruthy();
    expect(screen.getByTestId("where").textContent).toBe("/admin/reports?status=open");
  });

  it("goes to the list after an action when the report was opened from outside the app", async () => {
    renderPage(["/admin/reports/rep2"]);
    fireEvent.click(await screen.findByRole("button", { name: "Make private" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Make private" }).at(-1)!);
    expect(await screen.findByText("The list")).toBeTruthy();
    expect(screen.getByTestId("where").textContent).toBe("/admin/reports");
  });

  it("closes the dialog and loads the report again when an action fails", async () => {
    mocks.actOnReport.mockRejectedValue(new ApiRequestError(409, "conflict", "Already closed"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Make private" }));
    mocks.getReport.mockResolvedValue({ ...detail, status: "resolved", resolution: "dismissed" });
    fireEvent.click(screen.getAllByRole("button", { name: "Make private" }).at(-1)!);
    await waitFor(() => expect(mocks.getReport).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Make private" })).toBeNull());
    expect(screen.queryByText("Make this private?")).toBeNull();
    expect(screen.getByText("Dismissed")).toBeTruthy();
  });

  it("offers to try again when the report does not load", async () => {
    mocks.getReport.mockRejectedValueOnce(new Error("offline"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Copied from a cookbook")).toBeTruthy();
  });

  it("says when the report does not exist and leads back to the list", async () => {
    mocks.getReport.mockRejectedValue(new ApiRequestError(404, "not_found", "Not found"));
    renderPage();
    expect(await screen.findByText("Report not found")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to reports" }).getAttribute("href")).toBe("/admin/reports");
  });

  it("offers no actions on a resolved report", async () => {
    mocks.getReport.mockResolvedValue({ ...detail, status: "resolved", resolution: "made_private", resolvedBy: { id: "a", displayName: "Ada" }, resolutionNote: "Own words" });
    renderPage();
    expect(await screen.findByText("Made private · Ada · Own words")).toBeTruthy();
    expect(screen.queryByText("Actions")).toBeNull();
    expect(screen.queryByRole("button", { name: "Suspend owner" })).toBeNull();
  });
});
