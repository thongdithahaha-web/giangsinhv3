import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Images, Plus, Upload, X } from 'lucide-react';
import { validateNewMemory, type MemoryPhoto } from '../utils/giftState';
import { getMemoryArtworkDataUrl } from '../utils/proceduralArt';

interface AlbumModalProps {
  memories: MemoryPhoto[];
  initialMemoryId: string | null;
  onClose: () => void;
  onAddMemory: (memory: MemoryPhoto) => void;
}

const ART_CHOICES = [
  { key: 'lantern-street', label: 'Phố đèn lồng' },
  { key: 'cozy-fireplace', label: 'Bên lò sưởi' },
  { key: 'moonlit-skating', label: 'Sân băng đêm trăng' },
  { key: 'christmas-market', label: 'Chợ Giáng sinh' },
  { key: 'pine-cabin', label: 'Nhà gỗ rừng thông' },
  { key: 'starry-wish', label: 'Đêm sao ước nguyện' },
];

export function AlbumModal({
  memories,
  initialMemoryId,
  onClose,
  onAddMemory,
}: AlbumModalProps) {
  const [tab, setTab] = useState<'gallery' | 'add'>('gallery');
  const [focusedId, setFocusedId] = useState<string | null>(initialMemoryId);

  // Add form state
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [caption, setCaption] = useState('');
  const [artKey, setArtKey] = useState('lantern-street');
  const [customImageUrl, setCustomImageUrl] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);

  const artUrls = useMemo(() => {
    const map: Record<string, string> = {};
    ART_CHOICES.forEach((choice) => {
      map[choice.key] = getMemoryArtworkDataUrl(choice.key, 480, 480);
    });
    return map;
  }, []);

  const getSrc = (mem: MemoryPhoto) =>
    mem.customImageUrl || artUrls[mem.artKey] || getMemoryArtworkDataUrl(mem.artKey, 480, 480);

  const focusedIndex = focusedId ? memories.findIndex((m) => m.id === focusedId) : -1;
  const focusedMemory = focusedIndex >= 0 ? memories[focusedIndex] : null;

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    const check = validateNewMemory({ title, caption });
    if (!check.valid) {
      setFormError(check.error ?? 'Vui lòng nhập đầy đủ thông tin.');
      return;
    }

    const now = new Date();
    const dateStr = `${String(now.getDate()).padStart(2, '0')}/${String(
      now.getMonth() + 1,
    ).padStart(2, '0')}/${now.getFullYear()}`;

    const newMemory: MemoryPhoto = {
      id: `mem-${Date.now()}`,
      title: title.trim(),
      date: dateStr,
      location: location.trim() || 'Mùa Giáng sinh ấm áp',
      caption: caption.trim(),
      artKey,
      customImageUrl,
    };
    onAddMemory(newMemory);
    setTitle('');
    setLocation('');
    setCaption('');
    setCustomImageUrl(undefined);
    setFormError(null);
    setTab('gallery');
    setFocusedId(newMemory.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Album ảnh kỷ niệm Giáng sinh"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040d21]/82 p-2.5 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#233a6b] bg-[#0b1b3d] text-[#f1f5fb] shadow-2xl">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#1c315e] bg-[#081533] px-3.5 py-2.5 pr-12 sm:gap-4 sm:px-6 sm:py-4 lg:pr-6">
          <div className="flex items-center gap-3">
            <Images className="h-5 w-5 text-[#f7cb4f]" aria-hidden="true" />
            <div>
              <h2
                className="text-xl font-bold text-[#fff8e6] sm:text-2xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Album Ảnh Kỷ Niệm
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-[#132954] p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('gallery');
                  setFocusedId(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  tab === 'gallery'
                    ? 'bg-[#f7cb4f] text-[#0c1d3d]'
                    : 'text-[#c4d5f2] hover:text-white'
                }`}
              >
                Tất cả ảnh ({memories.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('add');
                  setFocusedId(null);
                }}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  tab === 'add'
                    ? 'bg-[#f7cb4f] text-[#0c1d3d]'
                    : 'text-[#c4d5f2] hover:text-white'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm kỷ niệm
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng album ảnh"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#243d70] bg-[#122650] text-[#dce7fa] transition-colors hover:bg-[#1a346b]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        {tab === 'add' ? (
          <form onSubmit={handleAddSubmit} className="flex-1 overflow-y-auto p-6 sm:p-8">
            <div className="mx-auto grid max-w-3xl grid-cols-1 gap-6 md:grid-cols-[240px_1fr]">
              {/* Polaroid preview */}
              <div className="flex flex-col items-center">
                <div className="w-full max-w-[230px] rounded-md bg-[#faf8f4] p-3 pb-6 text-[#1e293b] shadow-lg">
                  <img
                    src={customImageUrl || artUrls[artKey]}
                    alt="Xem trước ảnh kỷ niệm"
                    referrerPolicy="no-referrer"
                    className="aspect-square w-full rounded-xs object-cover"
                  />
                  <p
                    className="mt-3 truncate text-center text-sm font-semibold text-[#1e293b]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {title.trim() || 'Khoảnh khắc Giáng sinh'}
                  </p>
                </div>

                <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-lg border border-[#2c4a82] bg-[#132954] px-3.5 py-2 text-xs font-semibold text-[#e6effc] transition-colors hover:bg-[#1c3970]">
                  <Upload className="h-3.5 w-3.5" />
                  Tải ảnh từ máy
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              {/* Fields */}
              <div className="space-y-4">
                <div>
                  <label htmlFor="mem-title" className="mb-1 block text-xs font-semibold text-[#c5d7f5]">
                    Tên kỷ niệm
                  </label>
                  <input
                    id="mem-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ví dụ: Đêm Noel dạo phố"
                    className="w-full rounded-lg border border-[#264175] bg-[#081533] px-3.5 py-2.5 text-sm text-white placeholder:text-[#6d87b5] focus:border-[#f7cb4f] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="mem-location" className="mb-1 block text-xs font-semibold text-[#c5d7f5]">
                    Địa điểm
                  </label>
                  <input
                    id="mem-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Ví dụ: Nhà thờ lớn"
                    className="w-full rounded-lg border border-[#264175] bg-[#081533] px-3.5 py-2.5 text-sm text-white placeholder:text-[#6d87b5] focus:border-[#f7cb4f] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="mem-caption" className="mb-1 block text-xs font-semibold text-[#c5d7f5]">
                    Lời ghi chú kỷ niệm
                  </label>
                  <textarea
                    id="mem-caption"
                    rows={3}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Ghi lại cảm xúc đáng nhớ của khoảnh khắc này..."
                    className="w-full rounded-lg border border-[#264175] bg-[#081533] px-3.5 py-2.5 text-sm text-white placeholder:text-[#6d87b5] focus:border-[#f7cb4f] focus:outline-none"
                  />
                </div>

                {!customImageUrl && (
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[#c5d7f5]">
                      Hoặc chọn khung cảnh Giáng sinh có sẵn
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {ART_CHOICES.map((ch) => (
                        <button
                          key={ch.key}
                          type="button"
                          onClick={() => setArtKey(ch.key)}
                          className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                            artKey === ch.key
                              ? 'border-[#f7cb4f] bg-[#1a346b] text-[#fff3cc]'
                              : 'border-[#213a6b] bg-[#0e2047] text-[#adc3e8] hover:border-[#3b5d9c]'
                          }`}
                        >
                          {ch.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {formError && (
                  <p role="alert" className="text-sm font-medium text-rose-400">
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setTab('gallery')}
                    className="rounded-lg border border-[#264175] bg-[#10244d] px-4 py-2 text-sm font-medium text-[#d4e2fa] hover:bg-[#193469]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#f7cb4f] px-5 py-2 text-sm font-bold text-[#0c1d3d] transition-colors hover:bg-[#ffda6e]"
                  >
                    Treo lên cây thông
                  </button>
                </div>
              </div>
            </div>
          </form>
        ) : focusedMemory ? (
          /* Single Polaroid Focus View */
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-6 sm:p-8">
            <div className="grid w-full max-w-3xl grid-cols-1 items-center gap-7 md:grid-cols-[340px_1fr]">
              <div className="mx-auto w-full max-w-[330px] rounded-md bg-[#faf8f4] p-3.5 pb-6 text-[#1e293b] shadow-2xl">
                <img
                  src={getSrc(focusedMemory)}
                  alt={focusedMemory.title}
                  referrerPolicy="no-referrer"
                  className="aspect-square w-full rounded-xs object-cover"
                />
                <p
                  className="mt-3 text-center text-base font-bold text-[#1e293b]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {focusedMemory.title}
                </p>
              </div>

              <div className="flex flex-col justify-between space-y-5">
                <div>
                  <p className="text-xs font-medium text-[#9fb7e0]">
                    {focusedMemory.date} · {focusedMemory.location}
                  </p>
                  <h3
                    className="mt-1.5 text-2xl font-bold text-[#fff8e6] sm:text-3xl"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {focusedMemory.title}
                  </h3>
                  <p className="mt-4 text-base leading-relaxed text-[#dbe7fa]">
                    {focusedMemory.caption}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const prev = (focusedIndex - 1 + memories.length) % memories.length;
                      setFocusedId(memories[prev].id);
                    }}
                    aria-label="Ảnh kỷ niệm trước"
                    className="flex items-center gap-1.5 rounded-lg border border-[#29447a] bg-[#122650] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1a366e]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Trước
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (focusedIndex + 1) % memories.length;
                      setFocusedId(memories[next].id);
                    }}
                    aria-label="Ảnh kỷ niệm tiếp theo"
                    className="flex items-center gap-1.5 rounded-lg border border-[#29447a] bg-[#122650] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1a366e]"
                  >
                    Tiếp theo
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusedId(null)}
                    className="ml-auto text-xs font-semibold text-[#f7cb4f] underline-offset-4 hover:underline"
                  >
                    Xem toàn bộ album
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Polaroid Grid */
          <div className="flex-1 overflow-y-auto p-6">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {memories.map((mem) => (
                <button
                  key={mem.id}
                  type="button"
                  onClick={() => setFocusedId(mem.id)}
                  className="group flex flex-col rounded-md bg-[#faf8f4] p-3 pb-4 text-left text-[#1e293b] shadow-lg transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f7cb4f]"
                >
                  <div className="overflow-hidden rounded-xs bg-[#e2e8f0]">
                    <img
                      src={getSrc(mem)}
                      alt={mem.title}
                      referrerPolicy="no-referrer"
                      className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="mt-3 px-0.5">
                    <h3
                      className="truncate text-base font-bold text-[#142038]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {mem.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#64748b]">
                      {mem.date} · {mem.location}
                    </p>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#475569]">
                      {mem.caption}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
