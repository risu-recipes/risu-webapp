import { beforeEach, describe, expect, it, vi } from "vitest";
import { getImport, getImportInfo, runImport, uploadImport } from "./imports";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", async (importOriginal) => ({ ...(await importOriginal<typeof import("./client")>()), request: mocks.request }));

describe("imports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockResolvedValue({});
  });

  it("reads the limits", async () => {
    await getImportInfo();
    expect(mocks.request).toHaveBeenCalledWith("/me/imports");
  });

  it("uploads the file as raw bytes with its name, whatever its type", async () => {
    const file = new File(["{}"], "recipes.json", { type: "application/json" });
    await uploadImport(file);
    const [path, options] = mocks.request.mock.calls[0]!;
    expect(path).toBe("/me/imports");
    expect(options).toMatchObject({ method: "POST", query: { name: "recipes.json" } });
    expect(options.body).toBeInstanceOf(Blob);
    expect(options.body.type).toBe("application/octet-stream");
    expect(options.body.size).toBe(2);
  });

  it("polls and runs an import", async () => {
    await getImport("a/b");
    expect(mocks.request).toHaveBeenCalledWith("/me/imports/a%2Fb", { signal: undefined });
    await runImport("i1", { collections: true, history: false, planning: false, duplicates: "copy" });
    expect(mocks.request).toHaveBeenCalledWith("/me/imports/i1/run", { method: "POST", body: { collections: true, history: false, planning: false, duplicates: "copy" } });
  });
});
