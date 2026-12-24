import type { FC } from "react";
import { useEffect } from "react";
import { createBrowserRouter, createRoutesFromElements, Navigate, Route } from "react-router";
import { RouterProvider } from "react-router/dom";
import { AppShell, TabLayout } from "../components/layouts/appShell";
import { NotFound } from "../components/notFound/notFound";
import { RouteError } from "../components/routeError/routeError";
import { HomeStart } from "./collections/homeStart";
import { lazyPage, preloadPagesWhenIdle } from "./lazyPage";
import { MealPlan } from "./mealPlan/mealPlan";
import { SecurityRedirect } from "./settings/account/securityRedirect";
import { Settings } from "./settings/settings";
import { ShoppingList } from "./shoppingList/shoppingList";

const CollectionPage = lazyPage(() => import("./collections/collection/collectionPage"), "CollectionPage");
const Discover = lazyPage(() => import("./discover/discover"), "Discover");
const Admin = lazyPage(() => import("./admin/admin"), "Admin");
const AdminCategories = lazyPage(() => import("./admin/categories/categories"), "AdminCategories");
const AdminLabels = lazyPage(() => import("./admin/labels/labels"), "AdminLabels");
const AdminFoods = lazyPage(() => import("./admin/foods/foods"), "Foods");
const AdminFood = lazyPage(() => import("./admin/foods/foodEdit/foodEdit"), "FoodEdit");
const AdminUnmatchedFoods = lazyPage(() => import("./admin/foods/unmatched/unmatched"), "Unmatched");
const AdminSettings = lazyPage(() => import("./admin/settings/adminSettings"), "AdminSettings");
const AdminBackups = lazyPage(() => import("./admin/backups/backups"), "Backups");
const AdminReports = lazyPage(() => import("./admin/reports/reports"), "Reports");
const AdminReport = lazyPage(() => import("./admin/reports/reportPage/reportPage"), "ReportPage");
const AdminLogs = lazyPage(() => import("./admin/logs/logs"), "Logs");
const Invites = lazyPage(() => import("./admin/invites/invites"), "Invites");
const Users = lazyPage(() => import("./admin/users/users"), "Users");
const AdminUserPage = lazyPage(() => import("./admin/users/userPage/userPage"), "UserPage");
const AddRecipe = lazyPage(() => import("./addRecipe/addRecipe"), "AddRecipe");
const Cook = lazyPage(() => import("./cook/cook"), "Cook");
const ForgotPassword = lazyPage(() => import("./forgotPassword/forgotPassword"), "ForgotPassword");
const CookingHistory = lazyPage(() => import("./settings/cookingHistory/cookingHistory"), "CookingHistory");
const PlanSettings = lazyPage(() => import("./mealPlan/settings/planSettings"), "PlanSettings");
const RuleEdit = lazyPage(() => import("./mealPlan/ruleEdit/ruleEdit"), "RuleEdit");
const Rules = lazyPage(() => import("./mealPlan/rules/rules"), "Rules");
const Login = lazyPage(() => import("./login/login"), "Login");
const Data = lazyPage(() => import("./settings/data/data"), "Data");
const FileImport = lazyPage(() => import("./settings/data/fileImport/fileImport"), "FileImport");
const Account = lazyPage(() => import("./settings/account/account"), "Account");
const Devices = lazyPage(() => import("./settings/account/devices/devices"), "Devices");
const LinkedSignIns = lazyPage(() => import("./settings/account/linkedSignIns/linkedSignIns"), "LinkedSignIns");
const TwoFactorSettings = lazyPage(() => import("./settings/account/twoFactor/twoFactor"), "TwoFactor");
const Apps = lazyPage(() => import("./settings/apps/apps"), "Apps");
const HouseholdJoin = lazyPage(() => import("./householdJoin/householdJoin"), "HouseholdJoin");
const HouseholdPage = lazyPage(() => import("./settings/household/household"), "HouseholdPage");
const ApiKeys = lazyPage(() => import("./settings/apiKeys/apiKeys"), "ApiKeys");
const Mcp = lazyPage(() => import("./settings/mcp/mcp"), "Mcp");
const NutritionSettings = lazyPage(() => import("./settings/nutrition/nutritionSettings"), "NutritionSettings");
const NotificationSettings = lazyPage(() => import("./settings/notifications/notificationSettings"), "NotificationSettings");
const Notifications = lazyPage(() => import("./notifications/notifications"), "Notifications");
const SharedLinks = lazyPage(() => import("./settings/sharedLinks/sharedLinks"), "SharedLinks");
const SharedCook = lazyPage(() => import("./shared/sharedCook"), "SharedCook");
const SharedRecipe = lazyPage(() => import("./shared/sharedRecipe"), "SharedRecipe");
const Webhooks = lazyPage(() => import("./settings/webhooks/webhooks"), "Webhooks");
const Profile = lazyPage(() => import("./settings/profile/profile"), "Profile");
const RecipeView = lazyPage(() => import("./recipe/recipe"), "RecipeView");
const Register = lazyPage(() => import("./register/register"), "Register");
const ResetPassword = lazyPage(() => import("./resetPassword/resetPassword"), "ResetPassword");
const Setup = lazyPage(() => import("./setup/setup"), "Setup");
const WhatCanICook = lazyPage(() => import("./whatCanICook/whatCanICook"), "WhatCanICook");
const UserProfilePage = lazyPage(() => import("./userProfile/userProfile"), "UserProfilePage");
const TwoFactorSetup = lazyPage(() => import("./settings/twoFactorSetup/twoFactorSetup"), "TwoFactorSetup");
const Connect = lazyPage(() => import("./connect/connect"), "Connect");
const ConnectErrorPage = lazyPage(() => import("./connect/connectError"), "ConnectErrorPage");
const TwoFactor = lazyPage(() => import("./twoFactor/twoFactor"), "TwoFactor");

// A data router, so pages can use `useBlocker` (the recipe editor asks before leaving with unsaved changes)
const routes = createRoutesFromElements(
  <Route element={<AppShell />} errorElement={<RouteError />}>
    {/* A page that fails shows its error inside the app's frame */}
    <Route errorElement={<RouteError />}>
      <Route element={<TabLayout />}>
        <Route path="/" element={<HomeStart />} />
        <Route path="/discover" element={<Discover />} />
        <Route path="/meal-plan" element={<MealPlan />} />
        <Route path="/shopping-list" element={<ShoppingList />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/notifications" element={<Notifications />} />
      </Route>
      {/* One page for both, so the results show what the picker already loaded */}
      <Route path="/what-can-i-cook" element={<WhatCanICook />}>
        <Route index element={null} />
        <Route path="results" element={null} />
      </Route>
      <Route path="/meal-plan/rules" element={<Rules />} />
      <Route path="/meal-plan/rules/new" element={<RuleEdit />} />
      <Route path="/meal-plan/rules/:id" element={<RuleEdit />} />
      <Route path="/meal-plan/settings" element={<PlanSettings />} />
      <Route path="/settings/profile" element={<Profile />} />
      <Route path="/settings/household" element={<HouseholdPage />} />
      <Route path="/settings/security/*" element={<SecurityRedirect />} />
      <Route path="/settings/account/two-factor" element={<TwoFactorSettings />} />
      <Route path="/settings/account/two-factor/setup" element={<TwoFactorSetup />} />
      <Route path="/settings/account/linked" element={<LinkedSignIns />} />
      <Route path="/settings/account/devices" element={<Devices />} />
      <Route path="/settings/data" element={<Data />} />
      <Route path="/settings/data/import" element={<FileImport />} />
      <Route path="/settings/account" element={<Account />} />
      {/* Where it was before it moved to the meal plan's menu */}
      <Route path="/settings/cooking-history" element={<CookingHistory />} />
      <Route path="/settings/notifications" element={<NotificationSettings />} />
      <Route path="/settings/nutrition" element={<NutritionSettings />} />
      <Route path="/settings/shared-links" element={<SharedLinks />} />
      <Route path="/settings/api-keys" element={<ApiKeys />} />
      <Route path="/settings/webhooks" element={<Webhooks />} />
      <Route path="/settings/mcp" element={<Mcp />} />
      <Route path="/settings/apps" element={<Apps />} />
      <Route path="/s/:token" element={<SharedRecipe />} />
      <Route path="/s/:token/cook" element={<SharedCook />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/admin/users" element={<Users />} />
      <Route path="/admin/users/:id" element={<AdminUserPage />} />
      <Route path="/admin/invites" element={<Invites />} />
      <Route path="/admin/categories" element={<AdminCategories />} />
      <Route path="/admin/labels" element={<AdminLabels />} />
      <Route path="/admin/foods" element={<AdminFoods />} />
      <Route path="/admin/foods/new" element={<AdminFood />} />
      <Route path="/admin/foods/unmatched" element={<AdminUnmatchedFoods />} />
      <Route path="/admin/foods/:id" element={<AdminFood />} />
      <Route path="/admin/reports" element={<AdminReports />} />
      <Route path="/admin/reports/:id" element={<AdminReport />} />
      <Route path="/admin/backups" element={<AdminBackups />} />
      <Route path="/admin/logs" element={<AdminLogs />} />
      <Route path="/admin/settings" element={<AdminSettings />} />
      <Route path="/household/join" element={<HouseholdJoin />} />
      <Route path="/u/:username" element={<UserProfilePage />} />
      <Route path="/collections" element={<Navigate to="/?view=collections" replace />} />
      <Route path="/collections/:id" element={<CollectionPage />} />
      <Route path="/recipe/:id" element={<RecipeView />} />
      <Route path="/recipe/:id/cook" element={<Cook />} />
      <Route path="/add-recipe" element={<AddRecipe />} />
      <Route path="/edit/:id" element={<AddRecipe />} />
      <Route path="/categories" element={<Navigate to="/admin/categories" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/login/2fa" element={<TwoFactor />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password/:token" element={<ResetPassword />} />
      <Route path="/setup" element={<Setup />} />
      <Route path="/connect" element={<Connect />} />
      <Route path="/connect/error" element={<ConnectErrorPage />} />
      <Route path="*" element={<NotFound />} />
    </Route>
  </Route>
);

const router = createBrowserRouter(routes);

export const Router: FC = () => {
  useEffect(() => preloadPagesWhenIdle(), []);
  // Without transitions a page whose code is still loading shows the loading screen at once,
  // instead of the old page staying put with no sign that anything happened
  return <RouterProvider router={router} useTransitions={false} />;
};
