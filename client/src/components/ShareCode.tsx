import { QRCodeSVG } from "qrcode.react";

export default function ShareCode({ url }: { url: string }) {
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-sm text-primary">
        Show player QR code
      </summary>
      <QRCodeSVG
        value={url}
        marginSize={4}
        size={210}
        className="mt-3 max-w-full h-auto"
        title="Scan to open this player link"
      />
    </details>
  );
}
