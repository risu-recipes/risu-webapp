import type { FC } from "react";
import { Button } from "@heroui/react";
import { Copy } from "lucide-react";
import { copyText } from "@/utils/clipboard";

interface CopyFieldProps {
  value: string;
  label: string;
  copyLabel: string;
  messages: { success: string; failure: string };
}

export const CopyField: FC<CopyFieldProps> = ({ value, label, copyLabel, messages }) => (
  <div className="copy-field" role="group" aria-label={label}>
    <output className="copy-field__value">{value}</output>
    <Button size="sm" variant="secondary" onPress={() => void copyText(value, messages)}>
      <Copy />
      {copyLabel}
    </Button>
  </div>
);
