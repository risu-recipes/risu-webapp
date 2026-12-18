import type { FC, PropsWithChildren, ReactNode } from "react";
import { useNavigate } from "react-router";
import { Content } from "../layouts/content";
import { PageHeader } from "../pageHeader/pageHeader";

interface SubPageProps {
  title: string;
  /** Where the back button leads; the page before by default */
  backTo?: string;
  /** Bar at the bottom with the page's main action */
  footer?: ReactNode;
}

/** A page below another (profile, users, ...): header with back button, narrow padded body, optional footer bar. */
export const SubPage: FC<PropsWithChildren<SubPageProps>> = ({ title, backTo, footer, children }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-1 flex-col">
      <PageHeader title={title} onBack={backTo ? () => navigate(backTo) : undefined} />
      <Content narrow className="gap-6">
        {children}
      </Content>
      {footer}
    </div>
  );
};
