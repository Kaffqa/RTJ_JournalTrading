import React from 'react';
import ReactDOM from 'react-dom/client';
import { ConvexReactClient } from 'convex/react';
import { ConvexAuthProvider } from '@convex-dev/auth/react';
import { App } from '@/app/App';
import { api } from '../convex/_generated/api';
import '@/shared/styles/tokens.css';
import '@/shared/styles/global.css';

const convexUrl = (import.meta.env.VITE_CONVEX_URL as string | undefined)?.trim();

const MissingConvexEnv: React.FC = () => (
  <div
    style={{
      minHeight: '100vh',
      display: 'grid',
      placeItems: 'center',
      padding: 24,
    }}
  >
    <div className="card" style={{ maxWidth: 520, padding: 28 }}>
      <div className="lab" style={{ marginBottom: 8 }}>
        ROAD TO JOURNAL · SETUP REQUIRED
      </div>
      <h2 style={{ margin: '0 0 10px', fontSize: 20 }}>
        Koneksi Convex Belum Dikonfigurasi
      </h2>
      <p className="sm" style={{ lineHeight: 1.6, margin: '0 0 14px' }}>
        Environment <code>VITE_CONVEX_URL</code> belum diisi. Jalankan perintah berikut di folder{' '}
        <code>rtj-web-react</code> untuk menautkan deployment Convex Anda:
      </p>
      <pre
        style={{
          padding: '12px 14px',
          borderRadius: 12,
          background: 'var(--sf2)',
          border: '1px solid var(--bd-1)',
          overflowX: 'auto',
          fontSize: 12.5,
        }}
      >
        npx convex dev --configure=new
      </pre>
    </div>
  </div>
);

if (convexUrl) {
  const convex = new ConvexReactClient(convexUrl);
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ConvexAuthProvider
        client={convex}
        api={{
          refreshSession: api.auth.refreshSession,
          signOut: api.auth.signOut,
          isAuthenticated: api.auth.isAuthenticated,
        }}
      >
        <App />
      </ConvexAuthProvider>
    </React.StrictMode>
  );
} else {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <MissingConvexEnv />
    </React.StrictMode>
  );
}
