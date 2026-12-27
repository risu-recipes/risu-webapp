import type { FC, PropsWithChildren } from "react";
import { Alert } from "@heroui/react";

interface NoticeProps {
  status?: "danger" | "warning" | "success" | "default";
  title?: string;
}

/** Errors are announced */
export const Notice: FC<PropsWithChildren<NoticeProps>> = ({ status = "default", title, children }) => (
  <Alert status={status} role={status === "danger" ? "alert" : "status"}>
    <Alert.Indicator />
    <Alert.Content>
      {title && <Alert.Title>{title}</Alert.Title>}
      <Alert.Description>{children}</Alert.Description>
    </Alert.Content>
  </Alert>
);
