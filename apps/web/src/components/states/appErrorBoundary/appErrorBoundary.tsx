import type { ErrorInfo, ReactNode } from "react";
import { Button } from "@heroui/react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Component } from "react";
import { i18n } from "@/i18n/i18n";
import { PageState } from "../pageState/pageState";
import { isChunkLoadError } from "../routeError/routeError";

interface AppErrorBoundaryProps {
  children: ReactNode;
}

/**
 * Catches errors above the providers and the router, so it relies on neither, only on the i18n instance. Errors
 * inside a page end in `RouteError`.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, { error: unknown }> {
  override state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error("Unknown error") };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const update = isChunkLoadError(error);
    return (
      <main className="flex min-h-dvh flex-col">
        <PageState
          icon={update ? RefreshCw : TriangleAlert}
          title={i18n.t(update ? "errorState.updateTitle" : "errorState.title")}
          actions={<Button variant="primary" onPress={() => window.location.reload()}>{i18n.t("actions.reload")}</Button>}
        >
          {i18n.t(update ? "errorState.updateDescription" : "errorState.description")}
        </PageState>
      </main>
    );
  }
}
