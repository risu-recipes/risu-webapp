import type { UserExport } from "@risu/shared/export";
import type { Recipe } from "@risu/shared/recipe";
import type { StepTimer } from "@risu/shared/stepTimer";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { unzip } from "../test/zips";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

/** The first user is the admin; alice writes the recipes */
async function alice() {
  await createTestUser(test.ctx);
  return createTestUser(test.ctx);
}

const steps = [
  { id: "own", text: "Bake until golden", timer: { seconds: 1500 } },
  { id: "range", text: "Simmer", timer: { seconds: 600, maxSeconds: 900 } },
  { id: "off", text: "Rest for 1 hour, or overnight", timer: "off" },
  { id: "parsed", text: "Fry for one minute" },
];
const stepCategories = [{ name: "Curry", steps }];
const timersOf = (recipe: Pick<Recipe, "stepCategories">): (StepTimer | undefined)[] => recipe.stepCategories.flatMap((group) => group.steps.map((step) => step.timer));
const expectedTimers: (StepTimer | undefined)[] = [{ seconds: 1500 }, { seconds: 600, maxSeconds: 900 }, "off", undefined];

describe("a step's timer", () => {
  it("is saved on create and read back as sent; a step without one has none", async () => {
    const user = await alice();
    const created = await createRecipe(app, user, { stepCategories });
    expect(timersOf(created as Recipe)).toEqual(expectedTimers);
    expect("timer" in created.stepCategories[0].steps[3]).toBe(false);
    const read = (await jsonOf(await call(app, user, `/recipes/${created.id}`))) as Recipe;
    expect(timersOf(read)).toEqual(expectedTimers);
  });

  it("is replaced and removed by an update, also when the steps are sent without ids", async () => {
    const user = await alice();
    const created = await createRecipe(app, user, { stepCategories });
    const changed = [
      { text: "Bake until golden", timer: { seconds: 1800 } },
      { text: "Simmer 10 minutes" },
      { text: "Rest for 1 hour, or overnight", timer: "off" },
      { text: "Fry for one minute", timer: { seconds: 90 } },
    ];
    const response = await call(app, user, `/recipes/${created.id}`, { method: "PUT", body: { title: "Curry", language: "en", stepCategories: [{ name: "Curry", steps: changed }] } });
    expect(response.status).toBe(200);
    const updated = (await jsonOf(response)) as Recipe;
    expect(updated.stepCategories[0].steps.map((step) => step.id)).toEqual(["own", "range", "off", "parsed"]);
    expect(timersOf(updated)).toEqual([{ seconds: 1800 }, undefined, "off", { seconds: 90 }]);
  });

  it("goes along with a copy and into the data export", async () => {
    const user = await alice();
    const created = await createRecipe(app, user, { stepCategories });
    const copy = (await jsonOf(await call(app, user, `/recipes/${created.id}/copy`, { method: "POST" }))) as Recipe;
    expect(timersOf(copy)).toEqual(expectedTimers);
    const files = await unzip(new Uint8Array(await (await call(app, user, "/me/export")).arrayBuffer()));
    const exported = JSON.parse(new TextDecoder().decode(files.get("export.json"))) as UserExport;
    expect(exported.recipes.map(timersOf)).toContainEqual(expectedTimers);
  });

  it.each([
    ["an unknown word", "on"],
    ["no seconds", {}],
    ["zero seconds", { seconds: 0 }],
    ["more than a day", { seconds: 86401 }],
    ["part of a second", { seconds: 1.5 }],
    ["a range end that is not longer", { seconds: 600, maxSeconds: 600 }],
    ["a range end past a day", { seconds: 600, maxSeconds: 90000 }],
    ["null", null],
  ])("is refused with 400 for %s", async (_name, timer) => {
    const user = await alice();
    const response = await call(app, user, "/recipes", { body: { title: "Soup", language: "en", stepCategories: [{ steps: [{ text: "Boil", timer }] }] } });
    expect(response.status).toBe(400);
  });

  it("is described in the OpenAPI document", async () => {
    const document = await jsonOf(await call(app, undefined, "/openapi.json"));
    expect(JSON.stringify(document.components.schemas.Recipe)).toContain("maxSeconds");
  });
});
