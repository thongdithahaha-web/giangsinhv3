import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __GIFT_BOOTED__?: boolean;
  }
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(err: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: err?.message || 'Lỗi hiển thị trang quà tặng.',
    };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Fallback UI renders cleanly for restricted mobile WebViews
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            textAlign: 'center',
            background: 'radial-gradient(circle at 50% 35%, #122959 0%, #06122d 62%, #030817 100%)',
            color: '#eef4ff',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: '340px',
              width: '100%',
              borderRadius: '20px',
              border: '1px solid rgba(247, 203, 79, 0.35)',
              background: 'rgba(10, 24, 54, 0.94)',
              padding: '22px 18px',
            }}
          >
            <h1 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#fde68a' }}>
              Không thể hiển thị trọn vẹn trên trình duyệt này
            </h1>
            <p style={{ margin: '10px 0 0', fontSize: '13px', lineHeight: 1.5, color: '#cbd9f5' }}>
              Hãy bấm nút <strong>•••</strong> hoặc Chia sẻ để chọn <strong>Mở bằng Safari / Chrome</strong>.
            </p>
            {this.state.message && (
              <p style={{ margin: '10px 0 0', fontSize: '11px', opacity: 0.75 }}>
                {this.state.message.slice(0, 140)}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                marginTop: '14px',
                padding: '10px 18px',
                border: 0,
                borderRadius: '12px',
                background: '#f4c443',
                color: '#102042',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Tải lại trang
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

window.__GIFT_BOOTED__ = true;

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
