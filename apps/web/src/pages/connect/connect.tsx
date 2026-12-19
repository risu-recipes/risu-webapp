import type { ConsentResult } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { useCallback, useState } from "react";
import { useSearchParams } from "react-router";
import { isApiRequestError } from "../../api/client";
import { getConnectRequest } from "../../api/oauth";
import { ErrorState } from "../../components/errorState/errorState";
import { PageLoading } from "../../components/loading/pageLoading";
import { useAsync } from "../../hooks/useAsync";
import { ConnectDone } from "./connectDone";
import { ConnectError } from "./connectError";
import { ConsentForm } from "./consentForm";

/** `/connect?request=`: an AI app asks for access. Signed-out visitors log in first (the guard sends them). */
export const Connect: FC = () => {
  const [params] = useSearchParams();
  const requestId = params.get("request") ?? "";
  const load = useCallback(() => getConnectRequest(requestId), [requestId]);
  const { data, error, retry } = useAsync(load);
  const [allowed, setAllowed] = useState<ConsentResult | null>(null);

  if (allowed) return <ConnectDone result={allowed} />;
  if (error) {
    if (!isApiRequestError(error) || error.status !== 404) return <ErrorState onRetry={retry} />;
    return <ConnectError reason={error.code === "mcp_disabled" ? "mcp_disabled" : "expired"} />;
  }
  if (!data) return <PageLoading />;
  return <ConsentForm requestId={requestId} request={data} onAllowed={setAllowed} />;
};
