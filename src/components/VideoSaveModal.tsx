import { useState } from 'react';
import { Download, Film, Loader2, Sparkles, X } from 'lucide-react';
import {
  experienceRecorder,
  type RecordedExperienceVideo,
} from '../utils/experienceRecorder';

interface VideoSaveModalProps {
  onClose: () => void;
}

export function VideoSaveModal({ onClose }: VideoSaveModalProps) {
  const [status, setStatus] = useState<'prompt' | 'saving' | 'ready' | 'error'>('prompt');
  const [video, setVideo] = useState<RecordedExperienceVideo | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirmSave = async () => {
    setStatus('saving');
    setErrorMsg(null);
    try {
      const result = await experienceRecorder.stopAndBuildVideo();
      setVideo(result);
      setStatus('ready');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể tổng hợp video kỷ niệm trên trình duyệt này.',
      );
      setStatus('error');
    }
  };

  const handleDismiss = () => {
    experienceRecorder.dispose();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lưu video kỷ niệm Giáng sinh"
      data-testid="video-save-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060f]/82 p-4 backdrop-blur-sm"
    >
      <article
        className="relative w-full max-w-[460px] overflow-hidden rounded-2xl border-2 border-[#d4af37]/80 bg-[#faf6ee] p-6 text-[#2c2520] shadow-[0_28px_72px_rgba(0,0,0,0.72)]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0px, transparent 30px, rgba(180, 142, 110, 0.14) 30px, rgba(180, 142, 110, 0.14) 31px)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-xl border border-[#c7a063]/40"
        />

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Đóng thông báo lưu video"
          className="absolute top-3.5 right-3.5 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-[#d4c4ae] bg-white/85 text-[#5b4b3d] transition-colors hover:bg-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative z-10 flex flex-col items-center text-center">
          <span
            aria-hidden="true"
            className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#b4232d] text-white shadow-md"
          >
            <Film className="h-5 w-5" />
          </span>

          <p className="text-[10px] font-bold tracking-[0.26em] text-[#9b6b3a] uppercase">
            THƯ KỶ NIỆM GIÁNG SINH
          </p>
          <h2
            className="mt-1 text-xl font-bold text-[#a61b2b] sm:text-2xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {status === 'ready'
              ? 'Video Kỷ Niệm Đã Sẵn Sàng!'
              : 'Bạn có muốn lưu video nãy giờ bạn xem không?'}
          </h2>

          {status === 'prompt' && (
            <>
              <p className="mt-3 text-xs leading-relaxed text-[#4b3c32] sm:text-sm">
                Nhấn <strong>Có</strong> để hệ thống tổng hợp toàn bộ hiệu ứng bạn vừa xem (mở thiệp, chim cánh cụt nhảy múa, pháo hoa 3D &amp; chữ chúc trên bầu trời) thành video và tải xuống ngay.
              </p>

              <div className="mt-5 flex w-full flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void handleConfirmSave()}
                  data-testid="video-save-confirm-btn"
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#b4232d] px-4 py-2.5 text-xs font-bold text-white shadow-md transition-colors hover:bg-[#991b1b] sm:text-sm"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Có, lưu &amp; tải video</span>
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="rounded-xl border border-[#cbb79b] bg-white/80 px-4 py-2.5 text-xs font-semibold text-[#5c4a3b] transition-colors hover:bg-white sm:text-sm"
                >
                  Không, để sau
                </button>
              </div>
            </>
          )}

          {status === 'saving' && (
            <div className="mt-5 flex flex-col items-center gap-2 py-4">
              <Loader2 className="h-7 w-7 animate-spin text-[#b4232d]" />
              <p className="text-xs font-semibold text-[#5c4a3b]">
                Đang lưu toàn bộ hiệu ứng thành file video...
              </p>
            </div>
          )}

          {status === 'error' && (
            <div className="mt-4 w-full space-y-3">
              <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                {errorMsg}
              </p>
              <button
                type="button"
                onClick={handleDismiss}
                className="w-full rounded-xl border border-[#cbb79b] bg-white px-4 py-2 text-xs font-semibold text-[#4b3c32]"
              >
                Đóng
              </button>
            </div>
          )}

          {status === 'ready' && video && (
            <div className="mt-4 w-full space-y-3">
              <div className="overflow-hidden rounded-xl border border-[#d4c4ae] bg-black shadow-inner">
                <video
                  src={video.url}
                  controls
                  playsInline
                  autoPlay
                  muted
                  className="max-h-56 w-full object-contain"
                />
              </div>

              <p className="text-[11px] font-medium text-[#6b5a4d]">
                Thời lượng: ~{video.durationSec}s · Dung lượng:{' '}
                {(video.blob.size / (1024 * 1024)).toFixed(2)} MB (.{video.extension})
              </p>

              <div className="flex flex-col gap-2 sm:flex-row">
                <a
                  href={video.url}
                  download={`ky-niem-giang-sinh-${new Date().toISOString().slice(0, 10)}.${video.extension}`}
                  data-testid="video-download-link"
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#b4232d] px-4 py-2.5 text-xs font-bold text-white shadow-md transition-colors hover:bg-[#991b1b] sm:text-sm"
                >
                  <Download className="h-4 w-4" />
                  <span>Tải video xuống</span>
                </a>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="rounded-xl border border-[#cbb79b] bg-white/80 px-4 py-2.5 text-xs font-semibold text-[#5c4a3b] hover:bg-white sm:text-sm"
                >
                  Đóng
                </button>
              </div>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
