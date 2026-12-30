import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { renderWithProviders } from "@/test/renderWithProviders";
import { makeSource } from "@/test/sourceFixtures";
import { Sources } from "./sources";

const mocks = vi.hoisted(() => ({
  api: { listAdminSources: vi.fn(), previewSource: vi.fn(), createSource: vi.fn() },
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/api/sources", () => mocks.api);
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("recipe sources", () => {
  const renderPage = () => renderWithProviders(<Sources />, { route: "/admin/sources", path: "/admin/sources" });

  it("lists them with their recipes and languages, or that they are off", async () => {
    mocks.api.listAdminSources.mockResolvedValue([makeSource(), makeSource({ key: "source.a", name: "Risu Kitchen", isShown: false })]);
    renderPage();
    const list = await screen.findByRole("listbox", { name: "Recipe sources" });
    expect((await within(list).findAllByRole("option")).map((row) => row.textContent)).toEqual(["TheMealDB669 recipes · English", "Risu KitchenOff"]);
  });
});

describe("adding a source", () => {
  const openSheet = async () => {
    mocks.api.listAdminSources.mockResolvedValue([]);
    renderWithProviders(<Sources />, { route: "/admin/sources", path: "/admin/sources", otherRoutes: { "/admin/sources/:key": "Source page" } });
    await userEvent.click(await screen.findByRole("button", { name: "Add source" }));
    return within(await screen.findByRole("dialog", { name: "Add source" }));
  };
  let sheet: Awaited<ReturnType<typeof openSheet>>;
  const type = (name: string, text: string) => userEvent.type(sheet.getByRole("textbox", { name }), text);
  const press = (name: string) => userEvent.click(sheet.getByRole("button", { name }));

  it("adds TheMealDB with a key and opens its page", async () => {
    mocks.api.createSource.mockResolvedValue(makeSource());
    sheet = await openSheet();
    await press("Add source");
    expect(screen.getByText("Enter the API key.")).toBeTruthy();
    await type("API key", " 12345 ");
    await press("Add source");
    expect(await screen.findByText("Source page")).toBeTruthy();
    expect(mocks.api.createSource).toHaveBeenCalledExactlyOnceWith({ kind: "themealdb", apiKey: "12345" });
  });

  it("shows what an address offers first, and adds only what was shown", async () => {
    mocks.api.previewSource.mockResolvedValue({ name: "Risu Kitchen", recipeCount: 240, languages: ["de", "en"], hasTimes: true, hasServings: true });
    mocks.api.createSource.mockResolvedValue(makeSource());
    sheet = await openSheet();
    await userEvent.click(screen.getByRole("radio", { name: "Other address" }));
    await press("Check address");
    expect(screen.getByText(/Enter an address that starts with/)).toBeTruthy();
    await type("Address", "https://kitchen.example.org");
    await press("Check address");
    expect((await screen.findByText("Risu Kitchen")).parentElement!.textContent).toBe("Risu Kitchen240 recipes · German, EnglishTimes and servings included");
    expect(mocks.api.createSource).not.toHaveBeenCalled();
    await type("Address", "/list.json");
    expect(screen.queryByText("Risu Kitchen")).toBeNull();
    await press("Check address");
    await press("Add source");
    expect(await screen.findByText("Source page")).toBeTruthy();
    expect(mocks.api.createSource).toHaveBeenCalledExactlyOnceWith({ kind: "address", address: "https://kitchen.example.org/list.json", apiKey: "" });
  });

  it("says why it did not work", async () => {
    mocks.api.createSource.mockRejectedValue(new ApiRequestError(409, "source_key_refused", "x"));
    sheet = await openSheet();
    await type("API key", "wrong");
    await press("Add source");
    expect(mocks.toast.danger).toHaveBeenCalledWith("The source does not accept the API key.");
  });

  it("can be called off", async () => {
    sheet = await openSheet();
    await press("Cancel");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.api.createSource).not.toHaveBeenCalled();
  });

  it("starts empty when opened again, without the API key typed before", async () => {
    sheet = await openSheet();
    await userEvent.click(sheet.getByRole("radio", { name: "Other address" }));
    await type("API key", "secret");
    await press("Cancel");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.click(screen.getByRole("button", { name: "Add source" }));
    sheet = within(await screen.findByRole("dialog", { name: "Add source" }));
    expect(sheet.getByRole<HTMLInputElement>("textbox", { name: "API key" }).value).toBe("");
    expect(sheet.getByRole("radio", { name: "TheMealDB" }).getAttribute("aria-checked")).toBe("true");
  });

  it("stays on the list and shows the source there when it is added after the sheet was closed", async () => {
    let answer!: (source: ReturnType<typeof makeSource>) => void;
    mocks.api.createSource.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    sheet = await openSheet();
    await type("API key", "12345");
    await press("Add source");
    await press("Cancel");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    mocks.api.listAdminSources.mockResolvedValue([makeSource()]);
    answer(makeSource());
    expect(await screen.findByRole("option", { name: /TheMealDB/ })).toBeTruthy();
    expect(screen.queryByText("Source page")).toBeNull();
  });
});
