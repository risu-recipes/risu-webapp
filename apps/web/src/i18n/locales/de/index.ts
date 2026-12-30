import type { en } from "../en";
import type { Translation } from "@/i18n/translation";
import admin from "./admin";
import ai from "./ai";
import auth from "./auth";
import categories from "./categories";
import common from "./common";
import communities from "./communities";
import community from "./community";
import editor from "./editor";
import find from "./find";
import foods from "./foods";
import home from "./home";
import household from "./household";
import integrations from "./integrations";
import labels from "./labels";
import mealPlan from "./mealPlan";
import notifications from "./notifications";
import recipe from "./recipe";
import selection from "./selection";
import settings from "./settings";
import sharing from "./sharing";
import shopping from "./shopping";
import sources from "./sources";
import units from "./units";
import userProfile from "./userProfile";

export const de: Translation<typeof en> = {
  common,
  recipe,
  editor,
  home,
  mealPlan,
  shopping,
  auth,
  settings,
  categories,
  labels,
  admin,
  units,
  household,
  userProfile,
  notifications,
  sharing,
  integrations,
  communities,
  sources,
  community,
  foods,
  find,
  selection,
  ai,
};
