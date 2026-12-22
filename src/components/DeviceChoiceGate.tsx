import { Laptop, Smartphone, Sparkles } from 'lucide-react';
import { useMemo } from 'react';

interface DeviceChoiceGateProps {
  onSelectPhone: () => void;
  onSelectDesktop: () => void;
}

function detectLikelyMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  return mobileUa || window.innerWidth < 900;
}

export function DeviceChoiceGate({ onSelectPhone, onSelectDesktop }: DeviceChoiceGateProps) {
  const likelyMobile = useMemo(() => detectLikelyMobile(), []);

  return (
    <div
      data-testid="device-choice-gate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-choice-title"
      className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto px-4 py-6 text-[#f4f8ff]"
      style={{
        background:
          'radial-gradient(circle at 50% 28%, #16326d 0%, #091738 56%, #030816 100%)',
      }}
    >
      <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-[28px] border border-[#f7cb4f]/40 bg-[#091839]/92 px-5 py-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.68)] sm:px-7 sm:py-7">
        <div className="space-y-1.5">
          <p className="flex items-center justify-center gap-1.5 text-[11px] font-bold tracking-[0.22em] text-[#fde047] uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Tối ưu trải nghiệm 3D
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </p>
          <h1
            id="device-choice-title"
            className="text-xl font-bold leading-snug text-white sm:text-2xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Bạn đang xem bằng thiết bị nào?
          </h1>
          <p className="text-xs leading-relaxed text-[#c6d6f5]">
            Chọn đúng thiết bị để hệ thống tự động căn chỉnh bố cục, cỡ chữ và góc nhìn cây thông Noel 3D đẹp nhất.
          </p>
        </div>

        <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={onSelectPhone}
            data-testid="choose-phone-btn"
            className={`group relative flex flex-col items-center gap-2.5 rounded-2xl border p-4 text-center transition-all active:scale-[0.98] ${
              likelyMobile
                ? 'border-[#f7cb4f] bg-gradient-to-b from-[#1a3a7a] to-[#0f2554] shadow-[0_0_24px_rgba(247,203,79,0.28)]'
                : 'border-white/20 bg-[#0e214a]/80 hover:border-[#f7cb4f]/70 hover:bg-[#142d63]'
            }`}
          >
            {likelyMobile && (
              <span className="rounded-full bg-[#f7cb4f] px-2.5 py-0.5 text-[10px] font-extrabold text-[#12203f]">
                Đề xuất cho bạn
              </span>
            )}
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#f7cb4f]/40 bg-[#0a1938] text-[#fde68a]">
              <Smartphone className="h-6 w-6" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-bold text-white">Điện thoại</p>
              <p className="text-[11px] leading-snug text-[#bfd2f5]">
                Toàn màn hình xoay ngang, gọn nhẹ &amp; ẩn nút thừa
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onSelectDesktop}
            data-testid="choose-desktop-btn"
            className={`group relative flex flex-col items-center gap-2.5 rounded-2xl border p-4 text-center transition-all active:scale-[0.98] ${
              !likelyMobile
                ? 'border-[#f7cb4f] bg-gradient-to-b from-[#1a3a7a] to-[#0f2554] shadow-[0_0_24px_rgba(247,203,79,0.28)]'
                : 'border-white/20 bg-[#0e214a]/80 hover:border-[#f7cb4f]/70 hover:bg-[#142d63]'
            }`}
          >
            {!likelyMobile && (
              <span className="rounded-full bg-[#f7cb4f] px-2.5 py-0.5 text-[10px] font-extrabold text-[#12203f]">
                Đề xuất cho bạn
              </span>
            )}
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#93c5fd]/40 bg-[#0a1938] text-[#bfdbfe]">
              <Laptop className="h-6 w-6" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-bold text-white">Laptop / Máy tính</p>
              <p className="text-[11px] leading-snug text-[#bfd2f5]">
                Màn hình rộng chuẩn 3D &amp; hỗ trợ phím tắt
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
