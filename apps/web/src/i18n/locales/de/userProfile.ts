import type en from "../en/userProfile";
import type { Translation } from "@/i18n/translation";

const userProfile: Translation<typeof en> = {
  title: "Profil",
  options: "Optionen des Profils",
  report: "Profil melden",
  memberSince: "Dabei seit {{date}}",
  recipeCount_one: "{{count}} öffentliches Rezept",
  recipeCount_other: "{{count}} öffentliche Rezepte",
  recipes: "Rezepte",
  empty: "Noch keine öffentlichen Rezepte",
};

export default userProfile;
