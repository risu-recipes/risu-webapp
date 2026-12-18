import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Admin } from "./admin";

const mocks = vi.hoisted(() => ({ getOverview: vi.fn(), navigate: vi.fn() }));

vi.mock("../../api/admin", () => ({ getOverview: mocks.getOverview }));
vi.mock("react-router", async (importOriginal) => ({ ...(await importOriginal<object>()), useNavigate: () => mocks.navigate }));

const renderAdmin = () =>
  render(
    <MemoryRouter>
      <Admin />
    </MemoryRouter>
  );

describe("admin overview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("shows the counts, size and version", async () => {
    mocks.getOverview.mockResolvedValue({ users: 4, admins: 1, openInvites: 2, openReports: 3, recipes: 128, storageBytes: 340_000_000, version: "1.0.0" });
    renderAdmin();
    expect(await screen.findByText("340 MB")).toBeTruthy();
    expect(screen.getByText("128")).toBeTruthy();
    expect(screen.getByText("1.0.0")).toBeTruthy();
    expect(screen.getByText("2 open invites")).toBeTruthy();
    expect(screen.getByText("3 open reports")).toBeTruthy();
  });

  it("links to the admin pages, the logs, the categories and the labels", async () => {
    mocks.getOverview.mockResolvedValue({ users: 1, admins: 1, openInvites: 0, openReports: 0, recipes: 0, storageBytes: 0, version: "1.0.0" });
    renderAdmin();
    for (const name of ["Users", "Invites", "Reports", "Backups", "Logs", "Instance settings", "Categories", "Labels"]) {
      expect(await screen.findByRole("option", { name: new RegExp(name) })).toBeTruthy();
    }
  });

  it("offers to try again when loading failed", async () => {
    mocks.getOverview.mockRejectedValue(new Error("offline"));
    renderAdmin();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
