/* eslint-disable perfectionist/sort-imports */
// Must come first: it configures zod before any schema is built (see zodConfig.ts)
import "./zodConfig";
import { Toast } from "@heroui/react";
import React from "react";
import ReactDOM from "react-dom/client";
import { AppErrorBoundary } from "./components/states/appErrorBoundary/appErrorBoundary";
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
