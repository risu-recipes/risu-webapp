import type { ImportFormatModule } from "./importFormat";
import { mealie } from "./mealie";
import { nextcloud } from "./nextcloud";
import { paprika } from "./paprika";
import { risuExport } from "./risuExport";
import { risuRecipes } from "./risuRecipes";
import { schemaOrg } from "./schemaOrg";
import { tandoor } from "./tandoor";

/** Tried in order; the first `detect` wins */
export const importFormatModules: ImportFormatModule[] = [risuExport, risuRecipes, schemaOrg, nextcloud, mealie, tandoor, paprika];
