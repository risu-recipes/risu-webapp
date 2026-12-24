import { CodedHttpException } from "../../http/errors";

const statusOf = {
  invalid_url: 400,
  blocked_target: 400,
  site_not_found: 422,
  site_refused: 422,
  page_not_found: 422,
  site_error: 422,
  site_timeout: 422,
  page_too_large: 422,
  not_a_web_page: 422,
  unreachable: 422,
  no_recipe_found: 422,
} as const;

export type ImportErrorCode = keyof typeof statusOf;

/** Why a recipe could not be imported from a link; the code is what clients react to */
export class RecipeImportError extends CodedHttpException {
  constructor(code: ImportErrorCode, message: string) {
    super(statusOf[code], code, message);
  }
}
