import type { FC, PropsWithChildren, ReactNode } from "react";
import { PageHeader } from "@/components/navigation/pageHeader/pageHeader";
import { Content } from "../content";

interface SubPageProps {
  title: string;
  /** Where back leads when the app was opened on this page; home by default */
  backTo?: string;
  headerEnd?: ReactNode;
  intro?: ReactNode;
  footer?: ReactNode;
  /** Off for flows and error states */
  pageFooter?: boolean;
}

export const SubPage: FC<PropsWithChildren<SubPageProps>> = ({ title, backTo, headerEnd, intro, footer, pageFooter = true, children }) => {
  return (
    <div className="sub-page flex flex-1 flex-col">
      <div className="mx-auto w-full md:max-w-2xl">
        <PageHeader title={title} backTo={backTo} end={headerEnd} />
      </div>
      <Content narrow pageFooter={pageFooter} className="gap-6">
        {intro && <p className="hint px-1">{intro}</p>}
        {children}
      </Content>
      {footer}
    </div>
  );
};
