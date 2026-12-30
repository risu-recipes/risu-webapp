import type { CommunityRecipe, CommunityRecipeSummary, DiscoverRecipe } from "@risu/shared/community";
import type { Recipe } from "@risu/shared/recipe";
import type { TestUser } from "../test/authHelpers";
import type { TestNetwork, TestServer } from "../test/communityHelpers";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { categories, images, peerRecipes, peers, recipes, reports } from "../db/schema";
import { originsFor } from "../lib/recipes/recipeOrigins";
import { createPublicRecipe, updateRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { callAt, connect, createNetwork, discover, inviteLink, join } from "../test/communityHelpers";
import { metadataOf, photoWithGps, uploadPicture } from "../test/images";

let network: TestNetwork;
let jan: TestServer;
let mia: TestServer;
let anna: TestUser;
let tom: TestUser;
let id: string;

beforeEach(async () => {
  network = createNetwork();
  jan = await network.add("jan");
  mia = await network.add("mia");
  anna = await createTestUser(jan.ctx);
  tom = await createTestUser(mia.ctx, { email: "tom@example.org" });
  id = await connect(network, [jan, mia]);
});

afterEach(() => network.cleanup());

const titles = (items: DiscoverRecipe[]) => items.map(({ title }) => title);
const found = async (query: string, user: Pick<TestUser, "cookie"> | undefined = anna) => titles((await discover(jan, user, query)).items);
const pathOf = ({ server, id: recipeId }: Pick<CommunityRecipeSummary, "server" | "id">) => `/communities/servers/${server.key}/recipes/${recipeId}`;
const categoryId = (server: TestServer, name: string) => server.ctx.db.select().from(categories).where(eq(categories.name, name)).get()!.id;

async function theOne(): Promise<CommunityRecipeSummary> {
  await network.settle();
  const { items } = await discover(jan, anna, `from=${id}`);
  expect(items).toHaveLength(1);
  return items[0] as CommunityRecipeSummary;
}

describe("Discover with recipes of other servers", () => {
  it("lists them with their creator, server and stars, and only when asked to", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen", { prepTime: 600, cookingTime: 900 });
    await createPublicRecipe(mia.app, tom, "My secret", { visibility: "private" });
    await callAt(mia, mia.admin, `/recipes/${recipe.id}/rating`, { method: "PUT", body: { stars: 4 } });
    await createPublicRecipe(jan.app, jan.admin, "Pho");
    await network.settle();
    expect(await theOne()).toMatchObject({ id: recipe.id, title: "Miso ramen", ownerName: "tom", server: { name: "mia's kitchen" }, stars: { average: 4, count: 1 }, totalTime: 1500, coverUrl: null });
    expect(await found("from=everywhere")).toEqual(["Miso ramen", "Pho"]);
    expect(await found("")).toEqual(["Pho"]);
    expect(await found("from=here")).toEqual(["Pho"]);
    expect(await found(`from=${id}`)).toEqual(["Miso ramen"]);
    expect(await found("from=nothing")).toEqual([]);
  });

  it("never shows them to visitors, also when public content is open to them", async () => {
    await callAt(jan, jan.admin, "/admin/settings", { method: "PATCH", body: { publicContent: true } });
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    await createPublicRecipe(jan.app, jan.admin, "Pho");
    const { key } = (await theOne()).server;
    const visitor = await callAt(jan, undefined, "/discover?from=everywhere");
    expect(titles((await jsonOf(visitor)).items)).toEqual(["Pho"]);
    expect((await callAt(jan, undefined, `/communities/servers/${key}/recipes/x`)).status).toBe(401);
  });

  it("sorts and pages through both as one list", async () => {
    await createPublicRecipe(mia.app, tom, "Apple pie", { prepTime: 3000 });
    await createPublicRecipe(jan.app, jan.admin, "bread", { prepTime: 1000 });
    await createPublicRecipe(mia.app, tom, "Curry", { prepTime: 2000 });
    await createPublicRecipe(jan.app, jan.admin, "Dumplings");
    await network.settle();
    expect(await found("from=everywhere&sort=title")).toEqual(["Apple pie", "bread", "Curry", "Dumplings"]);
    expect(await found("from=everywhere&sort=totalTime")).toEqual(["bread", "Curry", "Apple pie", "Dumplings"]);
    expect(await found("from=everywhere&sort=newest")).toEqual(["Dumplings", "Curry", "bread", "Apple pie"]);
    expect(await found("from=everywhere&sort=notCookedRecently")).toEqual(["Apple pie", "bread", "Curry", "Dumplings"]);
    const page = await discover(jan, anna, "from=everywhere&sort=title&page=2&pageSize=3");
    expect(titles(page.items)).toEqual(["Dumplings"]);
    expect(page.total).toBe(4);
  });

  it("searches title, description and ingredients, best match first", async () => {
    await createPublicRecipe(mia.app, tom, "Weeknight noodles", { description: "With crème fraîche and a long description about many other things one could cook instead" });
    await createPublicRecipe(jan.app, jan.admin, "Creme brulee");
    await createPublicRecipe(mia.app, tom, "Salad", { ingredientCategories: [{ name: "", ingredients: [{ id: "i", name: "Radicchio" }] }] });
    await network.settle();
    expect(await found("from=everywhere&q=creme")).toEqual(["Creme brulee", "Weeknight noodles"]);
    expect(await found("from=everywhere&q=radic")).toEqual(["Salad"]);
    expect(await found("from=everywhere&q=radic&sort=title")).toEqual(["Salad"]);
    expect(await found("from=everywhere&q=nothing")).toEqual([]);
  });

  it("finds categories by name, the default ones in any language, and leaves labels to this server", async () => {
    await callAt(mia, mia.admin, "/admin/settings", { method: "PATCH", body: { defaultLanguage: "de" } });
    const own = await jsonOf(await callAt(mia, mia.admin, "/admin/categories", { body: { name: "Nudelgerichte", icon: "main", tint: "dinner" } }));
    await createPublicRecipe(mia.app, tom, "Miso ramen", { language: "de", categoryIds: [categoryId(mia, "Abendessen"), own.id] });
    expect(await theOne()).toMatchObject({ categoryIds: [categoryId(jan, "Dinner")], otherCategories: ["Nudelgerichte"] });
    expect(await found(`from=everywhere&category=${categoryId(jan, "Dinner")}`)).toEqual(["Miso ramen"]);
    expect(await found(`from=everywhere&category=${categoryId(jan, "Lunch")}`)).toEqual([]);
    expect(await found("from=everywhere&language=de")).toEqual(["Miso ramen"]);
    expect(await found("from=everywhere&language=en")).toEqual([]);
    expect(await found("from=everywhere&label=some")).toEqual([]);
  });

  it("finds one by a category that only its server has", async () => {
    const [brunch] = mia.ctx.db.insert(categories).values({ name: "Brunch", icon: "egg" }).returning().all();
    await createPublicRecipe(mia.app, tom, "Shakshuka", { categoryIds: [brunch.id] });
    await createPublicRecipe(mia.app, tom, "Miso ramen", { categoryIds: [categoryId(mia, "Dinner")] });
    await network.settle();
    expect(await found("from=everywhere&q=brunch")).toEqual(["Shakshuka"]);
    expect(await found("from=everywhere&q=abendessen")).toEqual(["Miso ramen"]);
  });

  it("filters them by time and difficulty like the ones of this server", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen", { prepTime: 600, cookingTime: 900, difficulty: 2 });
    await createPublicRecipe(mia.app, tom, "Croissants", { prepTime: 7200, difficulty: 5 });
    await createPublicRecipe(mia.app, tom, "Unknown");
    await createPublicRecipe(jan.app, jan.admin, "Pho", { prepTime: 1700, difficulty: 3 });
    await network.settle();
    expect(await found("from=everywhere&totalTimeUnder=1800&sort=totalTime")).toEqual(["Miso ramen", "Pho"]);
    expect(await found("from=everywhere&difficulty=easy")).toEqual(["Miso ramen"]);
    expect(await found("from=everywhere&difficulty=medium")).toEqual(["Pho"]);
    expect(await found(`from=${id}&difficulty=hard`)).toEqual(["Croissants"]);
  });

  it("follows every change, and asks only for what changed", async () => {
    const ramen = await createPublicRecipe(mia.app, tom, "Miso ramen");
    await createPublicRecipe(mia.app, tom, "Pho");
    await network.settle();
    await updateRecipe(mia.app, tom, ramen, { title: "Shoyu ramen" });
    network.requests.length = 0;
    await mia.ctx.communities.tellOthers();
    await jan.ctx.communities.readWaiting();
    expect(network.requests).toEqual(["POST jan.example.org/changed", "GET mia.example.org/recipes", "POST mia.example.org/recipes/entries"]);
    expect(await found("from=everywhere&sort=title")).toEqual(["Pho", "Shoyu ramen"]);
    expect(await found("from=everywhere&q=miso")).toEqual([]);
    await callAt(mia, tom, `/recipes/${ramen.id}`, { method: "DELETE" });
    await jan.ctx.communities.checkAll();
    expect(await found("from=everywhere")).toEqual(["Pho"]);
  });

  it("keeps the list of a server that is offline, but not for longer than a week", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    await network.settle();
    network.setOffline(mia);
    await jan.ctx.communities.checkAll();
    expect(await found("from=everywhere")).toEqual(["Miso ramen"]);
    jan.ctx.db.update(peers).set({ failingSince: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) }).run();
    expect(await found("from=everywhere")).toEqual([]);
  });

  it("takes no entry that is far too long", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    await createPublicRecipe(mia.app, tom, "Pho");
    network.answerWith(async (_url, pass) => {
      const response = await pass();
      const body = await response.json() as { entries?: { title: string; ingredients: string[] }[] };
      body.entries?.filter(({ title }) => title === "Pho").forEach((entry) => entry.ingredients = Array.from({ length: 1000 }, () => "x".repeat(100)));
      return Response.json(body, { status: response.status });
    });
    await jan.ctx.communities.checkAll();
    expect(await found("from=everywhere")).toEqual(["Miso ramen"]);
  });

  it("skips an entry it cannot read instead of all of them", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    await createPublicRecipe(mia.app, tom, "Pho");
    // As a server with other limits would have it
    mia.ctx.db.update(recipes).set({ title: "x".repeat(500) }).where(eq(recipes.title, "Pho")).run();
    await network.settle();
    expect(await found("from=everywhere")).toEqual(["Miso ramen"]);
  });
});

describe("a recipe of another server", () => {
  it("opens whole, with foods matched here, and is not kept", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen", { note: "Hot!" });
    const opened: CommunityRecipe = await jsonOf(await callAt(jan, anna, pathOf(await theOne())));
    expect(opened).toMatchObject({ id: recipe.id, title: "Miso ramen", note: "Hot!", ownerName: "tom", owner: { displayName: "tom" }, stepPictureUrls: {}, server: { name: "mia's kitchen" } });
    expect(opened.stepCategories[0].steps.map(({ text }) => text)).toEqual(["Boil", "Stir"]);
    expect(Object.keys(opened.ingredientFoods)).toEqual(["i1"]);
    expect(JSON.stringify(opened)).not.toContain(tom.id);
    expect(JSON.stringify(jan.ctx.db.select().from(peerRecipes).all())).not.toContain("Boil");
  });

  it("says what does not suit the viewer, whose diet its server never learns", async () => {
    await createPublicRecipe(mia.app, tom, "Porridge", { ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Milk", amount: 200, unit: "ml" }] }] });
    const path = pathOf(await theOne());
    expect(((await jsonOf(await callAt(jan, anna, path))) as CommunityRecipe).unsuitable).toEqual([]);
    await callAt(jan, anna, "/me/dietary-needs", { method: "PUT", body: { avoids: ["milk"] } });
    expect(((await jsonOf(await callAt(jan, anna, path))) as CommunityRecipe).unsuitable).toEqual(["milk"]);
  });

  it("is 404 once it is private, and leaves the list", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen");
    const path = pathOf(await theOne());
    await updateRecipe(mia.app, tom, recipe, { visibility: "private" });
    expect((await callAt(jan, anna, path)).status).toBe(404);
    expect(await found("from=everywhere")).toEqual([]);
  });

  it("says when its server does not answer", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const path = pathOf(await theOne());
    network.setOffline(mia);
    const response = await callAt(jan, anna, path);
    expect([response.status, (await jsonOf(response)).error]).toEqual([502, "server_unreachable"]);
  });

  it("cannot be used to call anything but recipes in the list", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const { server } = await theOne();
    network.requests.length = 0;
    for (const path of [`${server.key}/recipes/other`, `${server.key}/recipes/..%2Fmembers`, `${"x".repeat(43)}/recipes/x`, `${server.key}/recipes/other/images/cover`]) {
      expect((await callAt(jan, anna, `/communities/servers/${path}`)).status).toBe(404);
    }
    expect(network.requests).toEqual([]);
  });

  it("shows its pictures through this server", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen");
    await uploadPicture(mia.app, tom, `/recipes/${recipe.id}/cover`, await photoWithGps());
    await uploadPicture(mia.app, tom, `/recipes/${recipe.id}/steps/s1/picture`, await photoWithGps());
    const one = await theOne();
    expect(one.coverThumbUrl).toMatch(new RegExp(`^/api/v1${pathOf(one)}/images/cover-thumb\\?v=\\d+$`));
    const opened: CommunityRecipe = await jsonOf(await callAt(jan, anna, pathOf(one)));
    for (const url of [one.coverThumbUrl!, opened.coverUrl!, opened.stepPictureUrls.s1]) {
      const response = await callAt(jan, anna, url.replace("/api/v1", ""));
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/webp");
      expect(response.headers.get("cache-control")).toBe("private, max-age=86400");
      expect((await metadataOf(new Uint8Array(await response.arrayBuffer()))).format).toBe("webp");
      expect((await callAt(jan, undefined, url.replace("/api/v1", ""))).status).toBe(401);
    }
    expect((await callAt(jan, anna, `${pathOf(one)}/images/steps/s2`)).status).toBe(404);
  });

  it("does not wait for its pictures while its server is known not to answer", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen");
    await uploadPicture(mia.app, tom, `/recipes/${recipe.id}/cover`, await photoWithGps());
    const cover = (await theOne()).coverUrl!.replace("/api/v1", "");
    network.setOffline(mia);
    expect((await callAt(jan, anna, cover)).status).toBe(502);
    await jan.ctx.communities.readWaiting();
    network.setOffline(mia, false);
    network.requests.length = 0;
    expect((await callAt(jan, anna, cover)).status).toBe(502);
    expect(network.requests).toEqual([]);
    await jan.ctx.communities.readWaiting();
    expect((await callAt(jan, anna, cover)).status).toBe(200);
  });

  it("leaves the lists of the others while its owner is suspended", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    await theOne();
    await callAt(mia, mia.admin, `/admin/users/${tom.id}/ban`, { body: {} });
    await network.settle();
    expect(await found("from=everywhere")).toEqual([]);
    await callAt(mia, mia.admin, `/admin/users/${tom.id}/unban`, { method: "POST" });
    await network.settle();
    expect(await found("from=everywhere")).toEqual(["Miso ramen"]);
  });

  it("passes on nothing that is not a picture", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen");
    await uploadPicture(mia.app, tom, `/recipes/${recipe.id}/cover`, await photoWithGps());
    const one = await theOne();
    network.answerWith((url) => (url.pathname.endsWith("/cover") ? new Response("<script>", { headers: { "content-type": "text/html" } }) : undefined));
    expect((await callAt(jan, anna, one.coverUrl!.replace("/api/v1", ""))).status).toBe(404);
  });
});

describe("a copy of a recipe of another server", () => {
  const copyOf = async (one: CommunityRecipeSummary): Promise<Recipe> => {
    const response = await callAt(jan, anna, `${pathOf(one)}/copy`, { method: "POST" });
    expect(response.status).toBe(201);
    return jsonOf(response);
  };

  it("is private, has the pictures and stays when the original goes", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen", { categoryIds: [categoryId(mia, "Dinner")] });
    await uploadPicture(mia.app, tom, `/recipes/${recipe.id}/cover`, await photoWithGps());
    await uploadPicture(mia.app, tom, `/recipes/${recipe.id}/steps/s2/picture`, await photoWithGps());
    const one = await theOne();
    const copy = await copyOf(one);
    expect(copy).toMatchObject({ title: "Miso ramen", visibility: "private", rating: null, hasCover: true, stepPictureIds: ["s2"], categoryIds: [categoryId(jan, "Dinner")], owner: { id: anna.id } });
    expect(copy.basedOn).toEqual({ recipeId: recipe.id, ownerId: "", title: "Miso ramen", ownerName: "tom", ownerUsername: null, available: true, serverKey: one.server.key });
    expect((await callAt(jan, anna, `/images/recipes/${copy.id}/cover`)).status).toBe(200);
    await callAt(mia, tom, `/recipes/${recipe.id}`, { method: "DELETE" });
    await network.settle();
    const later = await jsonOf(await callAt(jan, anna, `/recipes/${copy.id}`));
    expect(later).toMatchObject({ title: "Miso ramen", basedOn: { title: "Miso ramen", available: false } });
  });

  it("is found again on the recipe by the one who made it, until it is deleted", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const one = await theOne();
    const other = await createTestUser(jan.ctx);
    const copyIdsFor = async (user: TestUser) => {
      const [listed] = (await discover(jan, user)).items as CommunityRecipeSummary[];
      const opened: CommunityRecipe = await jsonOf(await callAt(jan, user, pathOf(one)));
      return [listed.myCopyId, opened.myCopyId];
    };
    expect(await copyIdsFor(anna)).toEqual([null, null]);
    const first = await copyOf(one);
    jan.ctx.db.update(recipes).set({ createdAt: new Date(Date.now() - 1000) }).where(eq(recipes.id, first.id)).run();
    const second = await copyOf(one);
    expect(await copyIdsFor(anna)).toEqual([second.id, second.id]);
    expect(await copyIdsFor(other)).toEqual([null, null]);
    await callAt(jan, anna, `/recipes/${second.id}`, { method: "DELETE" });
    expect(await copyIdsFor(anna)).toEqual([first.id, first.id]);
    await callAt(jan, anna, `/recipes/${first.id}`, { method: "DELETE" });
    expect(await copyIdsFor(anna)).toEqual([null, null]);
  });

  it("leaves nothing behind when the server stops answering halfway", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen");
    await uploadPicture(mia.app, tom, `/recipes/${recipe.id}/cover`, await photoWithGps());
    const one = await theOne();
    network.answerWith((url) => (url.pathname.endsWith("/cover") ? new Response("down", { status: 503 }) : undefined));
    expect((await callAt(jan, anna, `${pathOf(one)}/copy`, { method: "POST" })).status).toBe(502);
    expect(jan.ctx.db.select().from(recipes).all()).toEqual([]);
  });

  it("shows in Discover when the search or the filter finds it but not its original", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const copy = await copyOf(await theOne());
    await updateRecipe(jan.app, anna, copy, { visibility: "public", title: "Nudelsuppe", language: "de" });
    await network.settle();
    const other = await createTestUser(jan.ctx);
    for (const [server, user] of [[jan, other], [mia, mia.admin]] as const) {
      const at = async (query: string) => titles((await discover(server, user, `from=everywhere${query}`)).items);
      expect(await at("")).toEqual(["Miso ramen"]);
      expect(await at("&language=de")).toEqual(["Nudelsuppe"]);
      expect(await at("&q=nudel")).toEqual(["Nudelsuppe"]);
      expect(await at("&q=miso")).toEqual(["Miso ramen"]);
    }
    // The recipes of this server are not in the list of a community, so nothing is there twice
    expect(titles((await discover(mia, mia.admin, `from=${id}`)).items)).toEqual(["Nudelsuppe"]);
  });

  it("does not offer its original while nobody could open it", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const copy = await copyOf(await theOne());
    const isAvailable = async () => (await jsonOf(await callAt(jan, anna, `/recipes/${copy.id}`))).basedOn.available;
    expect(await isAvailable()).toBe(true);
    jan.ctx.db.update(peers).set({ failingSince: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) }).run();
    expect(await isAvailable()).toBe(false);
    jan.ctx.db.update(peers).set({ failingSince: null }).run();
    const row = jan.ctx.db.select().from(recipes).where(eq(recipes.id, copy.id)).get()!;
    const isAvailableWhen = (enabled: boolean) => originsFor({ ...jan.ctx, config: { ...jan.ctx.config, communities: { ...jan.ctx.config.communities, enabled } } }, anna, [row]).get(copy.id)?.available;
    expect([isAvailableWhen(true), isAvailableWhen(false)]).toEqual([true, false]);
  });

  it("does without a picture that cannot be read", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen");
    await uploadPicture(mia.app, tom, `/recipes/${recipe.id}/cover`, await photoWithGps());
    await uploadPicture(mia.app, tom, `/recipes/${recipe.id}/steps/s2/picture`, await photoWithGps());
    const one = await theOne();
    network.answerWith((url) => (url.pathname.endsWith("/cover") ? new Response("no picture", { headers: { "content-type": "image/webp" } }) : undefined));
    expect(await copyOf(one)).toMatchObject({ hasCover: false, stepPictureIds: ["s2"] });
  });

  it("is known as one while its pictures still come in, and leaves none behind when it is deleted then", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen");
    await uploadPicture(mia.app, tom, `/recipes/${recipe.id}/cover`, await photoWithGps());
    const one = await theOne();
    network.answerWith(async (url) => {
      if (url.pathname.endsWith("/cover")) {
        const [listed] = (await discover(jan, anna)).items as CommunityRecipeSummary[];
        expect(listed.myCopyId).not.toBeNull();
        expect((await callAt(jan, anna, `/recipes/${listed.myCopyId}`, { method: "DELETE" })).status).toBe(204);
      }
      return undefined;
    });
    expect((await callAt(jan, anna, `${pathOf(one)}/copy`, { method: "POST" })).status).toBe(404);
    expect(jan.ctx.db.select().from(images).all()).toEqual([]);
  });

  it("gives way to its original in Discover on every server", async () => {
    const paul = await network.add("paul");
    const original = await createPublicRecipe(mia.app, tom, "Miso ramen");
    const copy = await copyOf(await theOne());
    await updateRecipe(jan.app, anna, copy, { visibility: "public", title: "Ramen by Anna" });
    expect((await join(paul, await inviteLink(jan, id))).status).toBe(201);
    await network.settle();
    const other = await createTestUser(jan.ctx);
    expect(await found("from=everywhere", other)).toEqual(["Miso ramen"]);
    expect(await found("from=here", other)).toEqual(["Ramen by Anna"]);
    expect(titles((await discover(mia, mia.admin)).items)).toEqual(["Miso ramen"]);
    expect(titles((await discover(paul, paul.admin)).items)).toEqual(["Miso ramen"]);
    // The original is hidden after a week without an answer
    paul.ctx.db.update(peers).set({ failingSince: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) }).where(eq(peers.key, (await theOne()).server.key)).run();
    expect(titles((await discover(paul, paul.admin)).items)).toEqual(["Ramen by Anna"]);
    await callAt(mia, tom, `/recipes/${original.id}`, { method: "DELETE" });
    await network.settle();
    expect(titles((await discover(paul, paul.admin)).items)).toEqual(["Ramen by Anna"]);
  });
});

describe("a copy, for a server that does not know the one of the original", () => {
  it("is a recipe like any other, and names the original once they share a community", async () => {
    const paul = await network.add("paul");
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const copy: Recipe = await jsonOf(await callAt(jan, anna, `${pathOf(await theOne())}/copy`, { method: "POST" }));
    await updateRecipe(jan.app, anna, copy, { visibility: "public" });
    await connect(network, [jan, paul], "Pizza friends");
    const copyOfAtPaul = () => paul.ctx.db.select().from(peerRecipes).where(eq(peerRecipes.recipeId, copy.id)).get()!.copyOfRecipeId;
    expect(titles((await discover(paul, paul.admin)).items)).toEqual(["Miso ramen"]);
    expect(copyOfAtPaul()).toBeNull();
    expect((await join(paul, await inviteLink(jan, id))).status).toBe(201);
    await network.settle();
    expect(copyOfAtPaul()).toBe(copy.basedOn!.recipeId);
  });
});

describe("a report about a recipe of another server", () => {
  it("is one per server while it is open", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const path = `${pathOf(await theOne())}/report`;
    const other = await createTestUser(jan.ctx);
    for (const user of [anna, other]) {
      expect((await callAt(jan, user, path, { body: { reason: "spam" } })).status).toBe(204);
    }
    expect(mia.ctx.db.select().from(reports).all()).toHaveLength(1);
  });

  it("is not mistaken for one of another server with the same name", async () => {
    const paul = await network.add("paul", { RISU_DEFAULTS_INSTANCE_NAME: "jan's kitchen" });
    await join(paul, await inviteLink(jan, id));
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    const path = `${pathOf(await theOne())}/report`;
    expect((await callAt(jan, anna, path, { body: { reason: "spam" } })).status).toBe(204);
    expect((await callAt(paul, paul.admin, path, { body: { reason: "copyright" } })).status).toBe(204);
    expect(mia.ctx.db.select().from(reports).all().map(({ reason }) => reason).sort()).toEqual(["copyright", "spam"]);
  });

  it("reaches the admins there with the name of the server, not of the person", async () => {
    const recipe = await createPublicRecipe(mia.app, tom, "Miso ramen");
    const path = `${pathOf(await theOne())}/report`;
    expect((await callAt(jan, anna, path, { body: { reason: "copyright", note: "From my book" } })).status).toBe(204);
    const { items } = await jsonOf(await callAt(mia, mia.admin, "/admin/reports"));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ targetId: recipe.id, title: "Miso ramen", reasons: ["copyright"], available: true });
    const detail = await jsonOf(await callAt(mia, mia.admin, `/admin/reports/${items[0].id}`));
    expect(detail.reports).toMatchObject([{ reporter: null, reporterServer: "jan's kitchen", note: "From my book" }]);
    expect(JSON.stringify(detail)).not.toContain(anna.username);
    const { items: notifications } = await jsonOf(await callAt(mia, mia.admin, "/notifications"));
    expect(notifications.map(({ kind }: { kind: string }) => kind)).toContain("report_new");
    expect((await callAt(mia, mia.admin, `/admin/reports/${items[0].id}/make-private`, { method: "POST" })).status).toBe(200);
    await network.settle();
    expect(await found("from=everywhere")).toEqual([]);
  });

  it("needs a reason the server knows", async () => {
    await createPublicRecipe(mia.app, tom, "Miso ramen");
    expect((await callAt(jan, anna, `${pathOf(await theOne())}/report`, { body: { reason: "boring" } })).status).toBe(400);
  });
});
