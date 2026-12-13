import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, QrCode, X } from 'lucide-react';

interface GiftQrModalProps {
  open: boolean;
  shareableUrl: string;
  passcode: string;
  onClose: () => void;
  onOpenGift: () => void;
}

export function GiftQrModal({
  open,
  shareableUrl,
  passcode,
  onClose,
  onOpenGift,
}: GiftQrModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Preserve portable #g= hash in QR up to 1800 chars (Level L fits ~2953 bytes) so stateless Vercel works;
  // automatically fall back to compact /g/:id URL for very large payloads.
  const compactUrl = (() => {
    if (!shareableUrl) return '';
    const hashIdx = shareableUrl.indexOf('#');
    return hashIdx > 0 ? shareableUrl.slice(0, hashIdx) : shareableUrl;
  })();

  const qrTargetUrl = shareableUrl.length <= 1800 ? shareableUrl : compactUrl;

  useEffect(() => {
    if (!open || !qrTargetUrl) return;
    let cancelled = false;
    const renderQr = (urlText: string, level: 'L' | 'M') =>
      QRCode.toDataURL(urlText, {
        width: 320,
        margin: 2,
        color: {
          dark: '#141e38',
          light: '#ffffff',
        },
        errorCorrectionLevel: level,
      });

    renderQr(qrTargetUrl, qrTargetUrl.length > 420 ? 'L' : 'M')
      .catch(() => (qrTargetUrl !== compactUrl && compactUrl ? renderQr(compactUrl, 'M') : ''))
      .then((url) => {
        if (!cancelled) setQrDataUrl(url || '');
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [open, qrTargetUrl, compactUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!shareableUrl) return;
    try {
      await navigator.clipboard.writeText(shareableUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // User can copy from the read-only input
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `qua-giang-sinh-3d-${passcode || '2512'}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      data-testid="gift-qr-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040a18]/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-2xl border border-[#ffb6cf]/35 bg-[#0c1833] p-6 text-[#f3f6ff] shadow-[0_24px_64px_rgba(2,8,24,0.7)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng cửa sổ mã QR"
          className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#d7e2ff] transition-colors hover:bg-white/15"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-center gap-2.5">
          <QrCode className="h-5 w-5 text-[#ffadc7]" />
          <h2 id="qr-modal-title" className="text-lg font-bold text-[#ffadc7]">
            Mã QR Món Quà Giáng Sinh
          </h2>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-[#b9c8e8]">
          Quét mã QR bằng camera điện thoại để mở trực tiếp món quà 3D. Đừng quên gửi kèm mật mã{' '}
          <strong className="font-bold tracking-widest text-[#ffe08a]">{passcode}</strong> nhé.
        </p>

        <div className="mx-auto mb-4 flex h-60 w-60 items-center justify-center rounded-2xl bg-white p-3 shadow-inner">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Mã QR mở link quà Giáng sinh 3D"
              className="h-full w-full rounded-lg object-contain"
            />
          ) : (
            <span className="text-xs font-medium text-slate-600">Đang tạo mã QR...</span>
          )}
        </div>

        <input
          type="text"
          readOnly
          value={shareableUrl}
          aria-label="Link quà tặng chia sẻ"
          onFocus={(e) => e.currentTarget.select()}
          className="mb-3 w-full rounded-xl border border-white/15 bg-[#071024] px-3 py-2 text-xs text-[#e6eeff] focus:border-[#ffadc7] focus:outline-none"
        />

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#ffadc7] px-3 py-2.5 text-xs font-bold text-[#2b0f1e] transition-colors hover:bg-[#ff97b8]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Đã copy' : 'Copy link'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadQr}
            disabled={!qrDataUrl}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#ffadc7]/40 bg-[#1a294d] px-3 py-2.5 text-xs font-semibold text-[#ffe0ec] transition-colors hover:bg-[#243866] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Tải QR</span>
          </button>

          <button
            type="button"
            onClick={onOpenGift}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-[#132245] px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1c3263]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Mở quà</span>
          </button>
        </div>
      </div>
    </div>
  );
}
