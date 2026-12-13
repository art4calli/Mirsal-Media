import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode, X } from 'lucide-react';
import { buildLineExternalUrl } from '../lib/mediaParser';

interface QrCodeModalProps {
  isOpen: boolean;
  title: string;
  shareUrl: string;
  onClose: () => void;
}

export const QrCodeModal: React.FC<QrCodeModalProps> = ({
  isOpen,
  title,
  shareUrl,
  onClose,
}) => {
  const [useLineMode, setUseLineMode] = useState(true);
  const [dataUrl, setDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const targetUrl = useLineMode
    ? buildLineExternalUrl(shareUrl.includes('?') ? `${shareUrl}&via=line` : `${shareUrl}?via=line`)
    : shareUrl;

  useEffect(() => {
    if (!isOpen || !targetUrl) return;
    let cancelled = false;
    QRCode.toDataURL(targetUrl, {
      width: 512,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, targetUrl]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `qr-${title.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]/g, '-').slice(0, 24) || 'link'}.png`;
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6 space-y-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <QrCode className="w-4 h-4 text-teal-700 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900 truncate">{title || 'رمز QR للرابط'}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setUseLineMode(true)}
            className={`py-1.5 px-2 font-medium rounded-md transition-colors cursor-pointer ${
              useLineMode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            لاين (متصفح خارجي)
          </button>
          <button
            type="button"
            onClick={() => setUseLineMode(false)}
            className={`py-1.5 px-2 font-medium rounded-md transition-colors cursor-pointer ${
              !useLineMode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            الرابط العادي
          </button>
        </div>

        <div className="flex justify-center bg-slate-50 border border-slate-200 rounded-lg p-4">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt="QR Code"
              className="w-52 h-52 object-contain rounded"
            />
          ) : (
            <div className="w-52 h-52 bg-slate-200 rounded animate-pulse" />
          )}
        </div>

        <p className="text-[11px] font-mono text-slate-500 truncate text-center" dir="ltr">
          {targetUrl}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={!dataUrl}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل PNG</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'نُسخ' : 'نسخ'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
