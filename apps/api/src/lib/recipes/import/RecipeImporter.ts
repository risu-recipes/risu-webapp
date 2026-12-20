import type { Lookup, TargetPolicy } from "../../http/outbound/targets";
import type { FetchLimits, FetchOnce } from "./guardedFetch";
import type { Category, ImportedRecipeJson } from "./toRecipeJson";
import { Buffer } from "node:buffer";
import { recipeInputSchema } from "@risu/shared/recipe";
import { checkTargetOffline, TargetError } from "../../http/outbound/targets";
import { defaultLimits, guardedGet } from "./guardedFetch";
import { RecipeImportError } from "./importError";
import { findRecipe } from "./schemaRecipe";
import { decodeEntities } from "./text";
import { imageUrlOf, toRecipeJson } from "./toRecipeJson";

export interface RecipeImporterDeps {
  /** One GET without following redirects; the real one stays on the addresses it checked (createPinnedGet) */
  fetchOnce: FetchOnce;
  lookup: Lookup;
  /** The categories of the instance, to match `recipeCategory` against */
  categories: () => Category[];
  policy: TargetPolicy;
  limits?: Partial<FetchLimits>;
  /** Sent as `User-Agent`: generic, names the app and nothing about the person */
  userAgent: string;
}

export interface ImportedPicture {
  contentType: string;
  bytes: Uint8Array;
}

export interface ImportResult {
  /** The recipe in the format of the editor's JSON import; nothing is saved */
  recipe: ImportedRecipeJson;
  /** The cover to offer, when the page has a picture that could be fetched */
  picture?: ImportedPicture;
}

/** Charset of the page: the header first, then a `<meta>` near the top, else UTF-8 */
function decodeHtml(bytes: Uint8Array, contentTypeHeader: string): string {
  const head = Buffer.from(bytes.subarray(0, 2048)).toString("latin1");
  const label = /charset\s*=\s*["']?([\w-]+)/i.exec(contentTypeHeader)?.[1] ?? /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1] ?? "utf-8";
  try {
    // The runtime knows more labels (windows-1252, iso-8859-1, ...) than its type lists; an unknown one throws
    return new TextDecoder(label as "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function metaContent(html: string, key: string): string | undefined {
  for (const tag of html.matchAll(/<meta\s[^>]*>/gi)) {
    const attrs = tag[0];
    const name = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
    const content = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    if (name?.toLowerCase() === key && content) {
      return decodeEntities(content[1] ?? content[2] ?? "").trim() || undefined;
    }
  }
  return undefined;
}

/**
 * Imports a recipe from a link: checks the link, fetches the page, reads the schema.org Recipe from its JSON-LD,
 * converts it to the recipe JSON the editor imports and fetches its picture. Everything it needs from outside comes in
 * through the constructor, so tests run on saved pages without a network. Nothing is saved.
 */
export class RecipeImporter {
  private readonly limits: FetchLimits;

  constructor(private readonly deps: RecipeImporterDeps) {
    this.limits = { ...defaultLimits, ...deps.limits };
  }

  /** Throws a RecipeImportError (see ImportErrorCode) */
  async import(link: string, options: { withPicture?: boolean } = {}): Promise<ImportResult> {
    const url = this.checkLink(link);
    const page = await guardedGet(url, this.guard(), {
      accept: "text/html,application/xhtml+xml",
      allowType: (type) => type === "text/html" || type === "application/xhtml+xml",
      maxBytes: this.limits.maxPageBytes,
    });
    const html = decodeHtml(page.bytes, page.contentTypeHeader);
    const found = findRecipe(html);
    if (!found) {
      throw new RecipeImportError("no_recipe_found", "No recipe found on this page");
    }
    const recipe = toRecipeJson(found, { url: page.url, htmlLang: /<html[^>]*?[\s"']lang\s*=\s*["']?([\w-]+)/i.exec(html)?.[1], siteName: metaContent(html, "og:site_name") }, this.deps.categories());
    const hasContent = recipe.title !== "" && (recipe.ingredientCategories.length > 0 || recipe.stepCategories.length > 0);
    // The same check the API applies when the recipe is saved, so what comes back can be saved as it is
    if (!hasContent || !recipeInputSchema.safeParse({ language: "en", ...recipe, rating: null }).success) {
      throw new RecipeImportError("no_recipe_found", "The recipe on this page is incomplete");
    }
    const imageUrl = options.withPicture === false ? undefined : imageUrlOf(found, page.url);
    return { recipe, picture: imageUrl ? await this.fetchPicture(imageUrl) : undefined };
  }

  /** Only web addresses, and what needs no network to refuse is refused before anything is fetched */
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
  private async fetchPicture(url: string): Promise<ImportedPicture | undefined> {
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
