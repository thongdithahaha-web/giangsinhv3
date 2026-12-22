import { Laptop, Smartphone } from 'lucide-react';

interface DeviceChoiceGateProps {
  onSelectPhone: () => void;
  onSelectDesktop: () => void;
}

export function DeviceChoiceGate({ onSelectPhone, onSelectDesktop }: DeviceChoiceGateProps) {
  return (
    <div
      data-testid="device-choice-gate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-choice-title"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#040b1d]/95 px-4 text-[#f4f8ff]"
    >
      <div className="w-full max-w-xs rounded-2xl border border-white/15 bg-[#0a1836] p-5 text-center shadow-2xl">
        <h1
          id="device-choice-title"
          className="text-base font-bold text-white"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Bạn dùng điện thoại hay laptop để xem?
        </h1>
        <p className="mt-1 text-xs text-[#b9c9e8]">
          Chọn để web tự tối ưu hiển thị phù hợp.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onSelectPhone}
            data-testid="choose-phone-btn"
            className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#f7cb4f]/45 bg-[#122652] px-3 py-3 text-xs font-semibold text-white transition-colors hover:border-[#f7cb4f] hover:bg-[#19336b] active:scale-[0.98]"
          >
            <Smartphone className="h-5 w-5 text-[#fde68a]" />
            <span>Điện thoại</span>
          </button>

          <button
            type="button"
            onClick={onSelectDesktop}
            data-testid="choose-desktop-btn"
            className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-[#102147] px-3 py-3 text-xs font-semibold text-white transition-colors hover:border-[#93c5fd] hover:bg-[#172e61] active:scale-[0.98]"
          >
            <Laptop className="h-5 w-5 text-[#bfdbfe]" />
            <span>Laptop</span>
          </button>
        </div>
      </div>
    </div>
  );
}
