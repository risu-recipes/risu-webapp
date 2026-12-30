import type { Lookup, TargetPolicy } from "../../http/outbound/targets";
import type { Category, ImportedRecipeJson } from "../parsing/toRecipeJson";
import type { FetchLimits, FetchOnce } from "./guardedFetch";
import { Buffer } from "node:buffer";
import { recipeInputSchema } from "@risu/shared/recipe";
import { checkTargetOffline, TargetError } from "../../http/outbound/targets";
import { metaContentOf, pageLanguageOf } from "../parsing/html";
import { findRecipe } from "../parsing/schemaRecipe";
import { decodeEntities } from "../parsing/text";
import { imageUrlOf, toRecipeJson } from "../parsing/toRecipeJson";
import { defaultLimits, guardedGet } from "./guardedFetch";
import { RecipeImportError } from "./importError";

export interface RecipeImporterDeps {
  /** The real one (createPinnedGet) stays on checked addresses */
  fetchOnce: FetchOnce;
  lookup: Lookup;
  categories: () => Category[];
  policy: TargetPolicy;
  limits?: Partial<FetchLimits>;
  /** `User-Agent`: names the app, nothing about the person */
  userAgent: string;
}

export interface ImportedPicture {
  contentType: string;
  bytes: Uint8Array;
}

export interface ImportResult {
  /** The recipe in the format of the editor's JSON import; nothing is saved */
  recipe: ImportedRecipeJson;
  picture?: ImportedPicture;
}

/** A page as read, for whoever wants more of it than its schema.org recipe */
export interface ReadPage {
  /** After redirects */
  url: string;
  siteName: string | undefined;
  html: string;
  /** Null without a complete one */
  recipe: ImportedRecipeJson | null;
  pictureUrl: string | undefined;
}

/** Same check as on save */
function isComplete(recipe: ImportedRecipeJson): boolean {
  const hasContent = recipe.title !== "" && (recipe.ingredientCategories.length > 0 || recipe.stepCategories.length > 0);
  return hasContent && recipeInputSchema.safeParse({ language: "en", ...recipe, rating: null }).success;
}

/** The picture a page shows when it is shared */
function sharePictureOf(html: string, pageUrl: string): string | undefined {
  const raw = decodeEntities(metaContentOf(html, "og:image") ?? "").trim();
  return raw && URL.canParse(raw, pageUrl) ? new URL(raw, pageUrl).href : undefined;
}

/** Header charset, then `<meta>`, else UTF-8 */
function decodeHtml(bytes: Uint8Array, contentTypeHeader: string): string {
  const head = Buffer.from(bytes.subarray(0, 2048)).toString("latin1");
  const label = /charset\s*=\s*["']?([\w-]+)/i.exec(contentTypeHeader)?.[1] ?? /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1] ?? "utf-8";
  try {
    // Runtime knows more labels than its type; unknown ones throw
    return new TextDecoder(label as "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

/** Dependencies are injected, so tests run without network. Nothing is saved */
export class RecipeImporter {
  private readonly limits: FetchLimits;

  constructor(private readonly deps: RecipeImporterDeps) {
    this.limits = { ...defaultLimits, ...deps.limits };
  }

  async import(link: string, options: { withPicture?: boolean } = {}): Promise<ImportResult> {
    const { recipe, pictureUrl } = await this.read(link);
    if (!recipe) {
      throw new RecipeImportError("no_recipe_found", "No complete recipe found on this page");
    }
    return { recipe, picture: pictureUrl && options.withPicture !== false ? await this.fetchPicture(pictureUrl) : undefined };
  }

  async read(link: string): Promise<ReadPage> {
    const url = this.checkLink(link);
    const page = await guardedGet(url, this.guard(), {
      accept: "text/html,application/xhtml+xml",
      allowType: (type) => type === "text/html" || type === "application/xhtml+xml",
      maxBytes: this.limits.maxPageBytes,
    });
    const html = decodeHtml(page.bytes, page.contentTypeHeader);
    const siteName = decodeEntities(metaContentOf(html, "og:site_name") ?? "").trim() || undefined;
    const found = findRecipe(html);
    const recipe = found && toRecipeJson(found, { url: page.url, htmlLang: pageLanguageOf(html), siteName }, this.deps.categories());
    return {
      url: page.url,
      siteName,
      html,
      recipe: recipe && isComplete(recipe) ? recipe : null,
      pictureUrl: (found && imageUrlOf(found, page.url)) ?? sharePictureOf(html, page.url),
    };
  }

  /** Refuses what it can before fetching */
  private checkLink(link: string): string {
    const text = link.trim();
    try {
      checkTargetOffline(text, { ...this.deps.policy, allowPublicHttp: true });
    } catch (error) {
      if (error instanceof TargetError) {
        throw new RecipeImportError(error.code === "blocked_target" ? "blocked_target" : "invalid_url", error.code === "blocked_target" ? "This address is not allowed" : "This is not a valid web address");
      }
      throw error;
    }
    return new URL(text).href;
  }

  private guard() {
    return { fetchOnce: this.deps.fetchOnce, lookup: this.deps.lookup, policy: { ...this.deps.policy, allowPublicHttp: true }, limits: this.limits, userAgent: this.deps.userAgent };
  }

  /** A picture that cannot be had never fails the import */
  async fetchPicture(url: string): Promise<ImportedPicture | undefined> {
    try {
      const picture = await guardedGet(url, this.guard(), {
        accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
        allowType: (type) => type.startsWith("image/") && type !== "image/svg+xml",
        maxBytes: this.limits.maxImageBytes,
      });
      return picture.bytes.byteLength > 0 ? { contentType: picture.contentType, bytes: picture.bytes } : undefined;
    } catch {
      return undefined;
    }
  }
}
