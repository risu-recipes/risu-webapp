import type { APIRequestContext } from "@playwright/test";
import type { Buffer } from "node:buffer";
import { expect, request } from "@playwright/test";
import { admin } from "./accounts";
import { E2E_BASE_URL } from "./e2eEnv";

/** A client of the server (or of another instance, with its `baseURL`); Better Auth refuses requests without an origin once a session cookie is involved */
export async function newApi(baseURL = E2E_BASE_URL): Promise<APIRequestContext> {
  return request.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL } });
}

/** A client of the API that is signed in as the account; its cookies stay in the client */
export async function signedInApi(email: string, password: string, baseURL = E2E_BASE_URL): Promise<APIRequestContext> {
  const api = await newApi(baseURL);
  const response = await api.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(response.ok(), `sign in as ${email}`).toBe(true);
  return api;
}

export const adminApi = () => signedInApi(admin.email, admin.password);

export async function patchSettings(api: APIRequestContext, settings: Record<string, unknown>): Promise<void> {
  const response = await api.patch("/api/v1/admin/settings", { data: settings });
  expect(response.ok(), "change the instance settings").toBe(true);
}

/** An invite link for the address, as the admin's page would show it once */
export async function createInviteLink(api: APIRequestContext, email?: string): Promise<string> {
  const response = await api.post("/api/v1/admin/invites", { data: email ? { email } : {} });
  expect(response.status()).toBe(201);
  return (await response.json()).link;
}

/** Makes a regular account the way an invited person would; returns its id */
export async function createUser(api: APIRequestContext, user: { name: string; email: string; password: string }, baseURL = E2E_BASE_URL): Promise<string> {
  const link = await createInviteLink(api, user.email);
  const token = new URL(link).searchParams.get("invite") ?? "";
  const visitor = await newApi(baseURL);
  const response = await visitor.post("/api/auth/sign-up/email", { data: user, headers: { "x-invite-token": token } });
  expect(response.ok(), `sign up ${user.email}`).toBe(true);
  const { user: created } = await response.json();
  await visitor.dispose();
  return created.id;
}

/** The link an admin copies for someone who forgot the password */
export async function createResetLink(api: APIRequestContext, userId: string): Promise<string> {
  const response = await api.post(`/api/v1/admin/users/${userId}/reset-link`);
  expect(response.status()).toBe(201);
  return (await response.json()).link;
}

interface RecipeSeed {
  title: string;
  visibility?: "private" | "household" | "public";
  language?: string;
  categoryIds?: string[];
  ingredients?: { name: string; amount: number; unit: string }[];
  servings?: number;
  /** What `servings` counts; "servings" when left out */
  makes?: string;
}

/** Makes a recipe with one ingredient group and one step; returns its id */
export async function createRecipe(api: APIRequestContext, seed: RecipeSeed): Promise<string> {
  const response = await api.post("/api/v1/recipes", {
    data: {
      title: seed.title,
      language: seed.language ?? "en",
      visibility: seed.visibility ?? "private",
      categoryIds: seed.categoryIds ?? [],
      amountsTo: { amount: seed.servings ?? 2, unit: seed.makes ?? "servings" },
      ingredientCategories: [{ name: "", ingredients: seed.ingredients ?? [{ name: "Flour", amount: 200, unit: "g" }] }],
      stepCategories: [{ name: "", steps: [{ text: "Mix everything." }] }],
    },
  });
  expect(response.status(), `create ${seed.title}`).toBe(201);
  return (await response.json()).id;
}

/** Puts a picture on the first step of a recipe made by `createRecipe` */
export async function addFirstStepPicture(api: APIRequestContext, recipeId: string, picture: Buffer): Promise<void> {
  const recipe = await (await api.get(`/api/v1/recipes/${recipeId}`)).json();
  const stepId: string = recipe.stepCategories[0].steps[0].id;
  const response = await api.put(`/api/v1/recipes/${recipeId}/steps/${stepId}/picture`, { data: picture, headers: { "Content-Type": "image/png" } });
  expect(response.ok(), "put the step picture").toBe(true);
}
