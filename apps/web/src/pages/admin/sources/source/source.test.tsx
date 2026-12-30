import { theMealDbKey } from "@risu/shared/source";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { renderWithProviders } from "@/test/renderWithProviders";
import { makeSource } from "@/test/sourceFixtures";
import { Source } from "./source";

const mocks = vi.hoisted(() => ({ getAdminSource: vi.fn(), updateSource: vi.fn(), deleteSource: vi.fn() }));

vi.mock("@/api/sources", () => mocks);

const renderPage = () => renderWithProviders(<Source />, { route: `/admin/sources/${theMealDbKey}`, path: "/admin/sources/:key", otherRoutes: { "/admin/sources": "All sources" } });

describe("the page of a source", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getAdminSource.mockResolvedValue(makeSource());
    mocks.updateSource.mockResolvedValue(makeSource());
    mocks.deleteSource.mockResolvedValue(undefined);
  });

  it("shows how many recipes it has and leads to the ingredients not matched", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "TheMealDB" })).toBeTruthy();
    expect(screen.getByText("669")).toBeTruthy();
    expect(screen.getByText("English")).toBeTruthy();
    expect((await screen.findByRole("option", { name: /Ingredients not matched/ })).getAttribute("href")).toBe("/admin/foods/unmatched");
    expect(screen.queryByText("The last update did not work")).toBeNull();
  });

  it("turns it off, and sends a key only when one was typed", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("switch", { name: "Show in Discover" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateSource).toHaveBeenLastCalledWith(theMealDbKey, { isShown: false }));
    await userEvent.type(screen.getByRole("textbox", { name: "API key" }), "new");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateSource).toHaveBeenLastCalledWith(theMealDbKey, { isShown: false, apiKey: "new" }));
  });

  it("says what went wrong with the last update", async () => {
    mocks.getAdminSource.mockResolvedValue(makeSource({ problem: "source_key_refused" }));
    renderPage();
    expect(await screen.findByText("The source does not accept the API key.")).toBeTruthy();
  });

  it("asks again while its recipes are read", async () => {
    mocks.getAdminSource.mockResolvedValueOnce(makeSource({ isUpdating: true, recipeCount: 0 }));
    renderPage();
    expect(await screen.findByText("Updating now")).toBeTruthy();
    expect(await screen.findByText("669", undefined, { timeout: 4000 })).toBeTruthy();
  });

  it("is removed after a question", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Remove" }));
    const dialog = within(await screen.findByRole("alertdialog", { name: "Remove TheMealDB?" }));
    await userEvent.click(dialog.getByRole("button", { name: "Remove" }));
    expect(await screen.findByText("All sources")).toBeTruthy();
    expect(mocks.deleteSource).toHaveBeenCalledExactlyOnceWith(theMealDbKey);
  });

  it("explains a source that is gone", async () => {
    mocks.getAdminSource.mockRejectedValue(new ApiRequestError(404, "not_found", "x"));
    renderPage();
    expect(await screen.findByRole("heading", { name: "This source does not exist" })).toBeTruthy();
  });
});
