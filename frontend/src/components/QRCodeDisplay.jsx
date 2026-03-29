import React from 'react';
import { QRCodeSVG } from 'qrcode.react';

export default function QRCodeDisplay({ url }) {
  if (!url) return null;
  return (
    <div className="flex flex-col items-center gap-2 p-4 bg-white rounded-xl border border-gray-200">
      <QRCodeSVG value={url} size={160} level="M" />
      <p className="text-xs text-gray-500 text-center break-all">{url}</p>
    </div>
  );
}
