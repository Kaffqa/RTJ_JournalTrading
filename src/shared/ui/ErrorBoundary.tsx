import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function isChunkLoadError(error: Error | null | undefined): boolean {
  const msg = String(error?.message || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('ChunkLoadError')
  );
}

/**
 * Prevents uncaught React render errors from blanking the entire workspace.
 * Auto-reloads once on stale Vite dynamic chunk errors after a fresh deploy.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error) {
    if (isChunkLoadError(error)) {
      try {
        const key = 'rtj_chunk_reloaded';
        if (sessionStorage.getItem(key) !== '1') {
          sessionStorage.setItem(key, '1');
          window.location.reload();
        }
      } catch {
        // ignore sessionStorage restrictions
      }
    }
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="empty card" style={{ maxWidth: 460, margin: '48px auto', padding: 28 }}>
        <div style={{ marginBottom: 10, color: 'var(--rd)' }}>
          <AlertTriangle size={28} strokeWidth={1.75} />
        </div>
        <h3 style={{ margin: '0 0 8px', fontSize: 17 }}>Tampilan gagal dimuat</h3>
        <p className="sm" style={{ margin: '0 0 18px', lineHeight: 1.5 }}>
          {this.state.message}
        </p>
        <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
          <button
            type="button"
            className="btn y"
            onClick={() => this.setState({ hasError: false, message: '' })}
          >
            <RotateCw size={14} /> Coba Lagi
          </button>
          <button
            type="button"
            className="btn sec"
            onClick={() => window.location.reload()}
          >
            Muat Ulang Halaman
          </button>
        </div>
      </div>
    );
  }
}
