import { Toast } from "@heroui/react";
import React from "react";
import ReactDOM from "react-dom/client";
import { AuthProvider } from "./contexts/authContext";
import { LiveProvider } from "./contexts/liveContext";
import { ShoppingListProvider } from "./contexts/shoppingListContext";
import { LanguageRoot } from "./i18n/languageRoot";
import { Router } from "./pages/router";
import "./i18n/i18n";
import "./styles/global.css";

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

root.render(
  <React.StrictMode>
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
  </React.StrictMode>
);
