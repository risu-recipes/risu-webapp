import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Admin } from "./admin";

const mocks = vi.hoisted(() => ({ getOverview: vi.fn(), navigate: vi.fn(), getAdminAi: vi.fn() }));

vi.mock("@/api/admin", () => ({ getOverview: mocks.getOverview }));
vi.mock("@/api/ai", () => ({ getAdminAi: mocks.getAdminAi }));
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
    mocks.getAdminAi.mockResolvedValue({ setup: null });
  });

  it.each([[{ enabled: true }, "On"], [{ enabled: false }, "Off"], [null, "Off"]])("says whether the AI assistant is on (%o)", async (setup, text) => {
    mocks.getAdminAi.mockResolvedValue({ setup });
    mocks.getOverview.mockReturnValue(new Promise(() => {}));
    renderAdmin();
    const row = await screen.findByRole("option", { name: /AI assistant/ });
    expect(row.getAttribute("href")).toBe("/admin/ai");
    expect(await within(row).findByText(text)).toBeTruthy();
  });

  it("shows grey tiles for the counts while they load", () => {
    mocks.getOverview.mockReturnValue(new Promise(() => {}));
    renderAdmin();
    expect(screen.getByRole("status", { name: "Loading" }).querySelectorAll(".skeleton").length).toBeGreaterThanOrEqual(4);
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

  it("groups the pages into General, Moderation and System, with the logs last", async () => {
    mocks.getOverview.mockResolvedValue({ users: 1, admins: 1, openInvites: 0, openReports: 0, recipes: 0, storageBytes: 0, version: "1.0.0" });
    renderAdmin();
    const groups = {
      General: ["Instance settings", "Categories", "Labels", "Foods", "Recipe sources", "AI assistant"],
      Moderation: ["Users", "Invites", "Reports"],
      System: ["Backups", "Logs"],
    };
    for (const [label, names] of Object.entries(groups)) {
      const list = await screen.findByRole("listbox", { name: label });
      expect((await within(list).findAllByRole("option")).map((o) => names.findIndex((n) => o.textContent?.startsWith(n)))).toEqual(names.map((_, i) => i));
    }
    const lists = screen.getAllByRole("listbox").map((l) => l.getAttribute("aria-label"));
    expect(lists).toEqual(["General", "Moderation", "System"]);
  });

  it("offers to try again when loading failed", async () => {
    mocks.getOverview.mockRejectedValue(new Error("offline"));
    renderAdmin();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
