import type { ImportFormatModule } from "./importFormat";
import { mealie } from "./mealie";
import { nextcloud } from "./nextcloud";
import { paprika } from "./paprika";
import { risuExport } from "./risuExport";
import { risuExportV1 } from "./risuExportV1";
import { risuRecipes } from "./risuRecipes";
import { schemaOrg } from "./schemaOrg";
import { tandoor } from "./tandoor";

/** Every format the import reads, tried in this order; the first whose `detect` says yes reads the file. A new format is one module and one entry here. */
export const importFormatModules: ImportFormatModule[] = [risuExport, risuExportV1, risuRecipes, schemaOrg, nextcloud, mealie, tandoor, paprika];
