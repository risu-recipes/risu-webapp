import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { jobOf, previewOf, summaryOf } from "@/test/importFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { FileImport } from "./fileImport";

const mocks = vi.hoisted(() => ({ getImportInfo: vi.fn(), uploadImport: vi.fn(), runImport: vi.fn(), getImport: vi.fn(), toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));
vi.mock("@/api/imports", () => ({ getImportInfo: mocks.getImportInfo, uploadImport: mocks.uploadImport, runImport: mocks.runImport, getImport: mocks.getImport }));

const file = new File(["zip"], "risu-export-mia-2026-12-21.zip");

const renderPage = () => renderWithProviders(<FileImport />, { route: "/settings/data/import", otherRoutes: { "/": "My library" } });

async function chooseFile(chosen = file) {
  await userEvent.upload(document.querySelector("input[type=file]") as HTMLInputElement, chosen);
}

describe("fileImport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getImportInfo.mockResolvedValue({ maxSizeMb: 50, formats: ["risu-export", "mealie", "paprika"] });
  });

  it("says which files it takes and how large they may be", async () => {
    renderPage();
    expect(await screen.findByText("Files up to 50 MB. This reads: Risu export (.zip), Mealie and Paprika (.paprikarecipes).")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Choose a file" })).toBeTruthy();
  });

  it("shows what is in the file and imports it with the choices made", async () => {
    mocks.uploadImport.mockResolvedValue(previewOf({ offers: { collections: true, history: true, planning: false } }));
    mocks.runImport.mockResolvedValue(jobOf("running"));
    mocks.getImport.mockResolvedValue(jobOf("done"));
    renderPage();
    await chooseFile();
    expect(await screen.findByText("Risu export of Mia, 21 Dec 2026 · 18 MB")).toBeTruthy();
    expect(screen.getByText("42 recipes with 128 pictures, their labels and categories")).toBeTruthy();
    expect(screen.getByText("210 cooked, 37 ratings")).toBeTruthy();
    // The file has no plan or list, so there is no switch for them
    expect(screen.queryByText("Meal plan and shopping list")).toBeNull();
    expect(screen.getByText("3 recipes have the same title as one of yours: Green Thai curry, Pancakes and Mia's Secret Chili.")).toBeTruthy();
    expect(screen.getByText("Imported recipes and collections are private. Share them again when you like.")).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "Import as copies" }));
    fireEvent.click(screen.getByRole("switch", { name: /Collections/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Import 42 recipes" }));
    await waitFor(() => expect(mocks.runImport).toHaveBeenCalledWith("imp-1", { collections: false, history: true, planning: false, duplicates: "copy" }));
    expect(await screen.findByText("18 of 39")).toBeTruthy();
    expect(screen.getByText("52 of 128")).toBeTruthy();

    expect(await screen.findByRole("heading", { name: "39 recipes imported" }, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByText("39 recipes with 124 pictures")).toBeTruthy();
    expect(screen.getByText("210 cooked entries and 37 ratings")).toBeTruthy();
    expect(screen.getByText("8 labels, 3 new categories")).toBeTruthy();
    expect(screen.getByText("3 recipes already here: Green Thai curry, Pancakes and Mia's Secret Chili")).toBeTruthy();
    expect(screen.getByText("4 pictures could not be read")).toBeTruthy();
    expect(screen.getByText("6 saved recipes of other people: they stay on the old server")).toBeTruthy();
  });

  it("goes to the recipes or back to choosing a file when done", async () => {
    mocks.uploadImport.mockResolvedValue(previewOf());
    mocks.runImport.mockResolvedValue(jobOf("done", { summary: summaryOf({ recipes: 1, pictures: 0, collections: 0, cooked: 0, ratings: 0, labels: 0, newCategories: 0 }, { duplicates: [], pictures: 0, savedRecipes: 0 }) }));
    const { router } = renderPage();
    await chooseFile();
    fireEvent.click(await screen.findByRole("button", { name: "Import 39 recipes" }));
    expect(await screen.findByRole("heading", { name: "1 recipe imported" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Skipped" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Import another file" }));
    expect(screen.getByRole("button", { name: "Choose a file" })).toBeTruthy();
    await chooseFile();
    fireEvent.click(await screen.findByRole("button", { name: "Import 39 recipes" }));
    fireEvent.click(await screen.findByRole("button", { name: "My recipes" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });

  it("names the formats it reads when a file is none of them", async () => {
    mocks.uploadImport.mockRejectedValue(new ApiRequestError(415, "unsupported_import", "No"));
    renderPage();
    await screen.findByText(/Files up to 50 MB/);
    await chooseFile(new File(["%PDF"], "my-recipes.pdf"));
    expect(await screen.findByText("This file can't be imported")).toBeTruthy();
    expect(screen.getByText("Choose one of these: Risu export (.zip), Mealie and Paprika (.paprikarecipes). Files up to 50 MB.")).toBeTruthy();
    expect(screen.getByText("Recipes from a website: use Import a recipe with the link instead.")).toBeTruthy();
    expect(screen.getByText("my-recipes.pdf")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Choose another file" })).toBeTruthy();
  });

  it("does not call the file unreadable when a demo refuses it", async () => {
    mocks.uploadImport.mockRejectedValue(new ApiRequestError(409, "demo_read_only", "No"));
    renderPage();
    await screen.findByText(/Files up to 50 MB/);
    await chooseFile();
    expect(await screen.findByText("This is a demo, you can't do that.")).toBeTruthy();
    expect(screen.queryByText("The file could not be read")).toBeNull();
  });

  it("tells the server's limit when the server found the file too large", async () => {
    mocks.uploadImport.mockRejectedValue(new ApiRequestError(413, "import_too_large", "The file is larger than 50 MB"));
    renderPage();
    await screen.findByText(/Files up to 50 MB/);
    await chooseFile();
    expect(await screen.findByText("This file is too large")).toBeTruthy();
    expect(screen.getByText("This server takes files up to 50 MB.")).toBeTruthy();
  });

  it("says that something in front of the server refused the file when a proxy answered, not that the file is over the server's limit", async () => {
    mocks.uploadImport.mockRejectedValue(new ApiRequestError(413, undefined, "Request Entity Too Large"));
    renderPage();
    await screen.findByText(/Files up to 50 MB/);
    await chooseFile();
    expect(await screen.findByText("The file was refused before it reached the server")).toBeTruthy();
    expect(screen.getByText("This server takes files up to 50 MB, but something in front of it (a reverse proxy, for example) allows less. Ask your admin to raise the upload limit there.")).toBeTruthy();
    expect(screen.queryByText("This file is too large")).toBeNull();
  });

  it("refuses a file over the server's limit without sending it", async () => {
    mocks.getImportInfo.mockResolvedValue({ maxSizeMb: 1, formats: ["risu-export"] });
    renderPage();
    await screen.findByText(/Files up to 1 MB/);
    await chooseFile(new File([new Uint8Array(1024 * 1024 + 1)], "huge.zip"));
    expect(await screen.findByText("This file is too large")).toBeTruthy();
    expect(screen.getByText("This server takes files up to 1 MB.")).toBeTruthy();
    expect(mocks.uploadImport).not.toHaveBeenCalled();
  });

  it("shows the warnings of the file and the switch for the plan, off at first", async () => {
    mocks.uploadImport.mockResolvedValue(previewOf({ duplicates: [], duplicateCount: 0, warnings: [{ code: "picture_unreadable", count: 2 }] }));
    renderPage();
    await chooseFile();
    expect(await screen.findByText("2 pictures are missing from the file.")).toBeTruthy();
    expect((screen.getByRole("switch", { name: /Meal plan and shopping list/ }) as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByText("Already here")).toBeNull();
  });

  it("tells when the import could not start", async () => {
    mocks.uploadImport.mockResolvedValue(previewOf());
    mocks.runImport.mockRejectedValue(new ApiRequestError(409, "import_busy", "Busy"));
    renderPage();
    await chooseFile();
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Import 39 recipes" })));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Another import is still running or ending. Try again in two minutes."));
  });
});
