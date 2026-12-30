import type { AdminFoodPage } from "@risu/shared/foods/foodApi";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/renderWithProviders";
import { Unchecked } from "./unchecked";

const mocks = vi.hoisted(() => ({ listAdminFoods: vi.fn() }));

vi.mock("@/api/foods", () => mocks);

const page = (patch: Partial<AdminFoodPage> = {}): AdminFoodPage => ({
  items: [{ id: "ajvar-1a2b3c", names: { en: { name: "Ajvar" } }, aisle: "pantry", contains: null, status: "own", deleted: false }],
  total: 1,
  page: 1,
  pageSize: 50,
  counts: { all: 812, own: 2, changed: 5, deleted: 1, unchecked: 1 },
  ...patch,
});

const renderUnchecked = () => renderWithProviders(<Unchecked />, { route: "/admin/foods/unchecked" });

describe("foods that are not checked yet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listAdminFoods.mockResolvedValue(page());
  });

  it("lists them, each leading to its page", async () => {
    renderUnchecked();
    expect((await screen.findByRole("option", { name: /Ajvar/ })).getAttribute("href")).toBe("/admin/foods/ajvar-1a2b3c");
    expect(mocks.listAdminFoods).toHaveBeenCalledWith({ filter: "unchecked", language: "en", page: 1, pageSize: 50 });
  });

  it("pages through a long list", async () => {
    mocks.listAdminFoods.mockResolvedValue(page({ total: 60 }));
    renderUnchecked();
    fireEvent.click(await screen.findByRole("button", { name: "Next" }));
    await waitFor(() => expect(mocks.listAdminFoods).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
  });

  it("says when every food is checked", async () => {
    mocks.listAdminFoods.mockResolvedValue(page({ items: [], total: 0 }));
    renderUnchecked();
    expect(await screen.findByText("Every food is checked.")).toBeTruthy();
  });

  it("can be loaded again after a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listAdminFoods.mockRejectedValueOnce(new Error("offline"));
    renderUnchecked();
    fireEvent.click(await screen.findByRole("button", { name: /Try again/ }));
    expect(await screen.findByRole("option", { name: /Ajvar/ })).toBeTruthy();
  });
});
