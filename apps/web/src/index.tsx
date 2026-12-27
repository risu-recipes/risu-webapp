/* eslint-disable perfectionist/sort-imports */
// Must come first: configures zod before any schema is built (zodConfig.ts)
import "./zodConfig";
import React from "react";
import ReactDOM from "react-dom/client";
import { AppErrorBoundary } from "./components/states/appErrorBoundary/appErrorBoundary";
import { Toasts } from "./components/states/toasts/toasts";
import { AuthProvider } from "./contexts/authContext";
import { LiveProvider } from "./contexts/liveContext";
import { ShoppingListProvider } from "./contexts/shoppingListContext";
import { i18nReady } from "./i18n/i18n";
import { LanguageRoot } from "./i18n/languageRoot";
import { Router } from "./pages/router";
import "./styles/global.css";
/* eslint-enable perfectionist/sort-imports */

const root = ReactDOM.createRoot(
  document.getElementById("root") as HTMLElement
);

// First render waits for the language texts; on failure it shows English
void i18nReady.finally(() =>
  root.render(
    <React.StrictMode>
      <AppErrorBoundary>
        <AuthProvider>
          <LiveProvider>
            <ShoppingListProvider>
              <LanguageRoot>
                <Router />
                <Toasts />
              </LanguageRoot>
            </ShoppingListProvider>
          </LiveProvider>
        </AuthProvider>
      </AppErrorBoundary>
    </React.StrictMode>
  )
);
