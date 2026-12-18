import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { deleteOneItem, deleteRecipe, getList, patchItem, patchRecipe, postCheck, postClear, postClearChecked, postItem, postRecipe, postRestore } from "../controllers/shoppingListController";
import { requireUser } from "../lib/auth/permissions";

export function shoppingListRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getList(ctx))
    .post("/recipes", postRecipe(ctx))
    .patch("/recipes/:id", patchRecipe(ctx))
    .delete("/recipes/:id", deleteRecipe(ctx))
    .post("/items", postItem(ctx))
    .post("/items/check", postCheck(ctx))
    .patch("/items/:id", patchItem(ctx))
    .delete("/items/:id", deleteOneItem(ctx))
    .post("/clear-checked", postClearChecked(ctx))
    .post("/clear", postClear(ctx))
    .post("/restore", postRestore(ctx));
}
