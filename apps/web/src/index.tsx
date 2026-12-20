/* eslint-disable perfectionist/sort-imports */
// Must come first: it configures zod before any schema is built (see zodConfig.ts)
import "./zodConfig";
import { Toast } from "@heroui/react";
import React from "react";
import ReactDOM from "react-dom/client";
import { AppErrorBoundary } from "./components/appErrorBoundary/appErrorBoundary";
import { AuthProvider } from "./contexts/authContext";
import { LiveProvider } from "./contexts/liveContext";
import { ShoppingListProvider } from "./contexts/shoppingListContext";
import { i18nReady } from "./i18n/i18n";
import { LanguageRoot } from "./i18n/languageRoot";
import { Router } from "./pages/router";
import "./styles/global.css";
/* eslint-enable perfectionist/sort-imports */

// After a release, an open tab may ask for a file of the old version that is gone:
// reload once to get the new version instead of failing
// (not again within a minute, so a file that is really missing can't cause a reload loop)
window.addEventListener("vite:preloadError", (event) => {
  const key = "reloaded-after-preload-error";
  const last = Number(sessionStorage.getItem(key) ?? 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem(key, String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

const root = ReactDOM.createRoot(
  document.getElementById("root") as HTMLElement
);

// The first screen waits for the texts of its language (another language than English is loaded first);
// if that fails it shows in English
void i18nReady.finally(() =>
  root.render(
    <React.StrictMode>
      <AppErrorBoundary>
        <AuthProvider>
          <LiveProvider>
            <ShoppingListProvider>
              <LanguageRoot>
                <Router />
                <Toast.Provider placement="top" />
              </LanguageRoot>
            </ShoppingListProvider>
          </LiveProvider>
        </AuthProvider>
      </AppErrorBoundary>
    </React.StrictMode>
  )
);
