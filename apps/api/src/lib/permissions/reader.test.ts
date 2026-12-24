import type { Viewer } from "../auth/permissions";
import { recipeInputSchema, recipeVisibilities } from "@risu/shared/recipe";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq, or } from "drizzle-orm";
import { collectionRecipes, collections, recipes } from "../../db/schema";
import { createTestUser } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { createHousehold } from "../../test/householdHelpers";
import { ensureDeletedUser } from "../auth/account/deletedUser";
import { hasOpenEntry } from "../collections/collectionView";
import { householdWhere, publicWhere } from "../recipes/readerScopes";
import { canRead, readerFor } from "./reader";

let test: ReturnType<typeof createTestContext>;

afterEach(() => test.cleanup());

/** One recipe of every visibility for everybody, each also alone in a collection of the same id */
async function seed() {
  const { db } = test.ctx;
  const [manager, member, suspendedMember] = [await createTestUser(test.ctx), await createTestUser(test.ctx), await createTestUser(test.ctx, { banned: true })];
  const [stranger, suspended] = [await createTestUser(test.ctx), await createTestUser(test.ctx, { banned: true })];
  createHousehold(test.ctx, [manager, member, suspendedMember]);
  const people = { manager, member, suspendedMember, stranger, suspended, deleted: { id: ensureDeletedUser(db) } };
  for (const [name, { id: ownerId }] of Object.entries(people)) {
    for (const visibility of recipeVisibilities) {
      const id = `${name}-${visibility}`;
      db.insert(recipes).values({ id, ownerId, ...recipeInputSchema.parse({ title: id, language: "en", visibility }) }).run();
      db.insert(collections).values({ id, ownerId: stranger.id, name: id, description: "", visibility: "private" }).run();
      db.insert(collectionRecipes).values({ collectionId: id, recipeId: id, position: 0 }).run();
    }
  }
  return people;
}

describe("who may read a recipe", () => {
  beforeEach(() => {
    // Without public content visitors see nothing, and are turned away before a list asks the database
    test = createTestContext({ RISU_DEFAULTS_PUBLIC_CONTENT: "true" });
  });

  it("is the owner, the household for Household ones, and everybody for Public ones of people who are not suspended", async () => {
    const people = await seed();
    const readableBy = (viewer: Viewer) => test.ctx.db.select().from(recipes).all().filter((recipe) => canRead(test.ctx, viewer, recipe)).map(({ id }) => id).sort();
    const open = ["deleted-public", "manager-public", "member-public", "stranger-public"];
    expect(readableBy(people.stranger)).toEqual([...open, "stranger-household", "stranger-private"].sort());
    expect(readableBy(people.member)).toEqual([...open, "manager-household", "member-household", "member-private", "suspendedMember-household"].sort());
  });

  it("is the same for one recipe and for the lists, which ask the database", async () => {
    const people = await seed();
    const { db } = test.ctx;
    for (const viewer of [null, ...Object.values(people)]) {
      const may = readerFor(test.ctx, viewer);
      const single = db.select().from(recipes).all().filter(may).map(({ id }) => id).sort();
      const listed = db
        .select({ id: recipes.id })
        .from(recipes)
        .where(or(publicWhere(db), viewer ? eq(recipes.ownerId, viewer.id) : undefined, viewer ? householdWhere(db, viewer.id) : undefined))
        .all();
      const inCollections = db.select({ id: collections.id }).from(collections).where(hasOpenEntry(db, viewer)).all();
      expect(listed.map(({ id }) => id).sort()).toEqual(single);
      expect(inCollections.map(({ id }) => id).sort()).toEqual(single);
    }
  });
});
