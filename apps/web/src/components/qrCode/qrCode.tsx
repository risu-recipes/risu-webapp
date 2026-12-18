import type { FC } from "react";
import QRCode from "qrcode";
import { useCallback } from "react";
import { useAsync } from "../../hooks/useAsync";

interface QrCodeProps {
  /** What the code holds, e.g. an `otpauth://` link */
  value: string;
  /** Describes the picture for screen readers */
  label: string;
}

/** A QR code, drawn in the browser; the secret in it never leaves the page. */
export const QrCode: FC<QrCodeProps> = ({ value, label }) => {
  const render = useCallback(() => QRCode.toDataURL(value, { margin: 0, width: 200, errorCorrectionLevel: "M" }), [value]);
  const { data } = useAsync(render);
  return (
    <div className="qr-code">
      {data ? <img src={data} alt={label} width={200} height={200} /> : <div className="size-[200px]" role="img" aria-label={label} />}
    </div>
  );
};
