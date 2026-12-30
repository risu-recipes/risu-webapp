import type { AiAvailability, AiImportResult } from "@risu/shared/ai";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { renderWithProviders } from "@/test/renderWithProviders";
import { ImportWithAi } from "./importWithAi";

const mocks = vi.hoisted(() => ({
  getAi: vi.fn(),
  importWithAi: vi.fn(),
  importRecipeFromUrl: vi.fn(),
  createRecipe: vi.fn(),
  putCover: vi.fn(),
  listCategories: vi.fn(),
  compressForReading: vi.fn(),
  compressRecipePhoto: vi.fn(),
  readClipboard: vi.fn(),
  copyText: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1", units: "original" }, userLoggedIn: true, isLoading: false }) }));
vi.mock("@/api/ai", () => ({ getAi: mocks.getAi, importWithAi: mocks.importWithAi }));
vi.mock("@/api/recipes", () => ({ createRecipe: mocks.createRecipe, importRecipeFromUrl: mocks.importRecipeFromUrl }));
vi.mock("@/api/images", () => ({ putCover: mocks.putCover }));
vi.mock("@/api/categories", () => ({ listCategories: mocks.listCategories }));
vi.mock("@/utils/photos/compressImage", () => ({ compressForReading: mocks.compressForReading, compressRecipePhoto: mocks.compressRecipePhoto }));
vi.mock("@/utils/clipboard", () => ({ readClipboard: mocks.readClipboard, copyText: mocks.copyText }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

type Available = Extract<AiAvailability, { available: true }>;
const ai: Available = { available: true, provider: "openai", readsImages: true, readsPdf: true, monthlyLimit: 100, used: 3 };

const soup = {
  title: "Lentil soup",
  difficulty: 1,
  prepTime: 900,
  cookingTime: 1800,
  ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Lentils", amount: 250, unit: "g" }] }],
  amountsTo: { amount: 4, unit: "servings" },
  stepCategories: [{ name: "", steps: [{ id: "s1", text: "Simmer.", ingredientRefs: ["i1"] }] }],
};
const answer = (extras: object = {}) => ({ recipe: soup, cover: null, estimated: [], ...extras }) as unknown as AiImportResult;

const renderPage = () => renderWithProviders(<ImportWithAi />, { route: "/add-recipe/ai", path: "/add-recipe/ai", otherRoutes: { "/recipe/:id": "Recipe page", "/add-recipe": "Editor", "/": "Home" } });
const textField = () => screen.findByRole<HTMLTextAreaElement>("textbox");
const submit = () => screen.getByRole<HTMLButtonElement>("button", { name: "Create recipe" });
const title = () => screen.findByLabelText<HTMLInputElement>("Title");
const save = () => userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
const describeDish = async (text = "Lentil soup") => {
  await userEvent.type(await textField(), text);
  await userEvent.click(submit());
};
const importLink = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Import recipe" }));
  await userEvent.type(await screen.findByRole("textbox", { name: "Recipe link" }), "https://example.com/chili{Enter}");
};
const photo = (name = "page.jpg", type = "image/jpeg") => new File(["x"], name, { type });
const chooseFiles = async (...files: File[]) => {
  await textField();
  await userEvent.upload(document.querySelector<HTMLInputElement>("input[multiple]")!, files);
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  URL.createObjectURL = vi.fn(() => "blob:page");
  URL.revokeObjectURL = vi.fn();
  mocks.getAi.mockResolvedValue(ai);
  mocks.listCategories.mockResolvedValue([]);
  mocks.importWithAi.mockResolvedValue(answer());
  mocks.createRecipe.mockResolvedValue({ recipe: { id: "new1" }, isNew: true });
  mocks.compressForReading.mockImplementation(async () => new Blob(["small"]));
  mocks.compressRecipePhoto.mockResolvedValue(new Blob(["cover"]));
});

describe("import with AI", () => {
  it("fills the editor with the recipe, and saves it only from there", async () => {
    const { router } = renderPage();
    expect(await screen.findByText("Texts and photos are sent to OpenAI.")).toBeTruthy();
    expect(submit().disabled).toBe(true);
    await describeDish(" Lentil soup ");
    expect((await title()).value).toBe("Lentil soup");
    expect(mocks.importWithAi).toHaveBeenCalledWith({ text: "Lentil soup", files: [] }, expect.any(AbortSignal));
    expect(screen.getByRole("button", { name: "250 gLentils" })).toBeTruthy();
    expect(screen.getByDisplayValue("Simmer.")).toBeTruthy();
    expect(screen.queryByText(/Estimated by AI/)).toBeNull();
    expect(mocks.createRecipe).not.toHaveBeenCalled();
    await save();
    expect(await screen.findByText("Recipe page")).toBeTruthy();
    expect(mocks.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ title: "Lentil soup", visibility: "private" }), expect.any(String));
    expect(router.state.location.pathname).toBe("/recipe/new1");
  });

  it("says what was estimated", async () => {
    mocks.importWithAi.mockResolvedValue(answer({ estimated: ["times", "servings"] }));
    renderPage();
    await describeDish();
    expect(await screen.findByText("Estimated by AI, as your source doesn't say: the times and the servings.")).toBeTruthy();
  });

  it("no longer says what was estimated once another recipe is imported in its place", async () => {
    mocks.importWithAi.mockResolvedValue(answer({ estimated: ["times"] }));
    mocks.importRecipeFromUrl.mockResolvedValue({ recipe: { ...soup, title: "Chili" }, cover: null });
    renderPage();
    await describeDish();
    await screen.findByText(/Estimated by AI/);
    await importLink();
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe("Chili"));
    expect(screen.queryByText(/Estimated by AI/)).toBeNull();
  });

  it("does not offer AI for a link in the editor, as that would lead to the same page", async () => {
    mocks.importRecipeFromUrl.mockRejectedValue(new ApiRequestError(422, "no_recipe_found", "technical"));
    renderPage();
    await describeDish();
    await title();
    await importLink();
    expect(await screen.findByRole("button", { name: "Import again" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Read the page with AI" })).toBeNull();
  });

  it("saves the picture of the page with the recipe", async () => {
    mocks.importWithAi.mockResolvedValue(answer({ cover: { contentType: "image/png", data: btoa("pic") } }));
    renderPage();
    await describeDish();
    await title();
    await save();
    await waitFor(() => expect(mocks.putCover).toHaveBeenCalledWith("new1", expect.any(Blob)));
  });

  it("asks before an unsaved recipe is left", async () => {
    renderPage();
    await describeDish();
    await title();
    await userEvent.click(screen.getByRole("button", { name: "Close without saving" }));
    expect(await screen.findByText("Discard your changes?")).toBeTruthy();
  });

  it("sends photos made smaller and a PDF as it is, with what is added to them", async () => {
    renderPage();
    const pdf = photo("soup.pdf", "application/pdf");
    await chooseFiles(photo(), pdf, photo("other.jpg"));
    expect(screen.getByRole("img", { name: "Page 1" })).toBeTruthy();
    expect(screen.getByText("soup.pdf")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove page 3" }));
    expect(screen.queryByRole("img", { name: "Page 3" })).toBeNull();
    await userEvent.type(screen.getByLabelText("Anything to add? (optional)"), "for 2");
    await userEvent.click(submit());
    await waitFor(() => expect(mocks.importWithAi).toHaveBeenCalled());
    const { text, files } = mocks.importWithAi.mock.calls[0]![0] as { text: string; files: Blob[] };
    expect(text).toBe("for 2");
    expect(files).toHaveLength(2);
    expect(files[0]!.size).toBe(5);
    expect(files[1]).toBe(pdf);
  });

  it("sends a photo as it is when the browser cannot read it", async () => {
    mocks.compressForReading.mockRejectedValue(new Error("unreadable"));
    renderPage();
    const heic = photo("page.heic", "image/heic");
    await chooseFiles(heic);
    await userEvent.click(submit());
    await waitFor(() => expect(mocks.importWithAi.mock.calls[0]?.[0].files).toEqual([heic]));
  });

  it("takes at most ten files", async () => {
    renderPage();
    await chooseFiles(...Array.from({ length: 11 }, (_, index) => photo(`${index}.jpg`)));
    expect(screen.getAllByRole("img", { name: /^Page/ })).toHaveLength(10);
    expect(mocks.toast.danger).toHaveBeenCalledWith("At most 10 photos and files at once.");
  });

  it("refuses files that are too large together before sending them", async () => {
    mocks.compressForReading.mockResolvedValue({ size: 21_000_000 });
    renderPage();
    await chooseFiles(photo());
    await userEvent.click(submit());
    expect(await screen.findByText("The files are too large together (at most 20 MB).")).toBeTruthy();
    expect(mocks.importWithAi).not.toHaveBeenCalled();
  });

  it("shows the reason of the AI and keeps the text to try again", async () => {
    mocks.importWithAi.mockResolvedValue({ recipe: null, reason: "The page is too blurry." });
    renderPage();
    await describeDish("Soup");
    expect(await screen.findByRole("heading", { name: "No recipe yet" })).toBeTruthy();
    expect(screen.getByText("The page is too blurry.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Enter manually" }).getAttribute("href")).toBe("/add-recipe");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect((await textField()).value).toBe("Soup");
  });

  it("explains a failed request", async () => {
    mocks.importWithAi.mockRejectedValue(new ApiRequestError(422, "ai_out_of_credit", "technical"));
    renderPage();
    await describeDish();
    expect(await screen.findByText("The account at the AI provider has no credit left.")).toBeTruthy();
  });

  it("goes back to the form when cancelled, and ignores a late answer", async () => {
    let finish: (result: AiImportResult) => void = () => {};
    mocks.importWithAi.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderPage();
    await describeDish("Soup");
    expect(await screen.findByRole("heading", { name: "Reading your recipe…" })).toBeTruthy();
    await waitFor(() => expect(mocks.importWithAi).toHaveBeenCalled());
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect((mocks.importWithAi.mock.calls[0]![1] as AbortSignal).aborted).toBe(true);
    await act(async () => finish(answer()));
    expect((await textField()).value).toBe("Soup");
  });

  it("reads a link it was opened with right away, once", async () => {
    const { router } = renderWithProviders(<ImportWithAi />, { route: "/", path: "/add-recipe/ai", otherRoutes: { "/": "Home" } });
    await act(() => router.navigate("/add-recipe/ai", { state: { link: "https://example.com/soup" } }));
    expect((await title()).value).toBe("Lentil soup");
    expect(mocks.importWithAi).toHaveBeenCalledExactlyOnceWith({ text: "https://example.com/soup", files: [] }, expect.any(AbortSignal));
    expect(router.state.location.state).toBeNull();
  });

  it("offers no photos for a model that cannot read them, and names an own server", async () => {
    mocks.getAi.mockResolvedValue({ ...ai, provider: "custom", readsImages: false, readsPdf: false });
    renderPage();
    expect(await screen.findByLabelText("Text or link")).toBeTruthy();
    expect(screen.queryByRole("option", { name: /photo/ })).toBeNull();
    expect(screen.getByText("Texts are sent to the AI server your admin chose.")).toBeTruthy();
  });

  it("says when the requests of the month are used up", async () => {
    mocks.getAi.mockResolvedValue({ ...ai, used: 100 });
    renderPage();
    await userEvent.type(await textField(), "Soup");
    expect(screen.getByText("Your AI requests for this month are used up.")).toBeTruthy();
    expect(submit().disabled).toBe(true);
  });
});

describe("import with an own AI chat", () => {
  const paste = () => userEvent.click(screen.getByRole("button", { name: "Paste answer" }));

  beforeEach(() => mocks.getAi.mockResolvedValue({ available: false }));

  it("copies the instructions", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Copy instructions" }));
    expect(mocks.copyText).toHaveBeenCalledWith(expect.stringContaining("into JSON"), { success: "AI instructions copied", failure: "Could not copy to the clipboard" });
  });

  it("shows the pasted recipe, also out of a code block with words around it", async () => {
    mocks.readClipboard.mockResolvedValue(`Here you go:\n\`\`\`json\n${JSON.stringify(soup)}\n\`\`\`\nEnjoy!`);
    renderPage();
    await screen.findByText("Use your own AI chat");
    await paste();
    expect((await title()).value).toBe("Lentil soup");
  });

  it("shows an answer it cannot read with what is wrong, to fix it there", async () => {
    mocks.readClipboard.mockResolvedValue("Sorry, no recipe");
    renderPage();
    await screen.findByText("Use your own AI chat");
    await paste();
    expect(await screen.findByText(/this is not valid JSON/i)).toBeTruthy();
    const field = screen.getByLabelText<HTMLTextAreaElement>("Answer of the AI chat");
    expect(field.value).toBe("Sorry, no recipe");
    await userEvent.clear(field);
    await userEvent.click(field);
    await userEvent.paste(JSON.stringify(soup));
    await userEvent.click(screen.getByRole("button", { name: "Show recipe" }));
    expect((await title()).value).toBe("Lentil soup");
  });

  it("gives an empty field where the clipboard cannot be read", async () => {
    mocks.readClipboard.mockResolvedValue(null);
    renderPage();
    await screen.findByText("Use your own AI chat");
    await paste();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Answer of the AI chat").value).toBe("");
  });
});
