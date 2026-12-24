import type { FC, ReactNode } from "react";
import { ArrowLeftRight } from "lucide-react";
import { initialOf } from "@/utils/integrations/accessText";

interface ConnectHeaderProps {
  /** The name the app gave itself */
  clientName: string;
  /** Where the app gets the code back: the one thing it cannot make up, so it shows under its tile unless the text names it */
  host?: string;
  title: ReactNode;
  text: ReactNode;
}

/** Top of the login and consent pages of a connection: the app's tile, arrows, this instance's logo, a heading. */
export const ConnectHeader: FC<ConnectHeaderProps> = ({ clientName, host, title, text }) => (
  <div className="flex flex-col items-center gap-2 text-center">
    <div className="flex items-start gap-3">
      <span className="flex w-24 flex-col items-center gap-1.5">
        <span className="connect-tile" aria-hidden>
          {initialOf(clientName)}
        </span>
        {host && (
          <span className="hint max-w-full font-mono text-xs break-all" data-testid="redirect-host">
            {host}
          </span>
        )}
      </span>
      <ArrowLeftRight className="text-muted mt-4 size-5" aria-hidden />
      <span className="flex w-24 flex-col items-center gap-1.5" aria-hidden>
        <span className="connect-tile" data-kind="instance">
          <img src="/logo.svg" alt="" className="size-10" />
        </span>
      </span>
    </div>
    <h1 className="section-title mt-1 text-xl">{title}</h1>
    <p className="text-muted max-w-full text-sm">{text}</p>
  </div>
);
