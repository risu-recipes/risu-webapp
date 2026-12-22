import { createConfig } from "@risu/eslint-config";

// The built-in food lists are generated data files, written by the data build in its own layout
export default createConfig().append({ ignores: ["src/lib/foods/data/*.json"] });
