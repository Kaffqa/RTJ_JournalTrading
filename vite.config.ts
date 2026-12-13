import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

function rtjSeoAbsoluteUrlsPlugin(): Plugin {
  let siteUrl = '';
  return {
    name: 'rtj-seo-absolute-urls',
    configResolved(resolved) {
      const env = loadEnv(resolved.mode, resolved.root, '');
      siteUrl = (env.VITE_SITE_URL || process.env.VITE_SITE_URL || '')
        .trim()
        .replace(/\/+$/, '');
    },
    transformIndexHtml(html) {
      if (!siteUrl) return html;
      let out = html
        .replace(
          'property="og:image" content="/icons/RTJ.jpeg"',
          `property="og:image" content="${siteUrl}/icons/RTJ.jpeg"`
        )
        .replace(
          'name="twitter:image" content="/icons/RTJ.jpeg"',
          `name="twitter:image" content="${siteUrl}/icons/RTJ.jpeg"`
        );
      if (!out.includes('rel="canonical"')) {
        out = out.replace(
          '</head>',
          `    <link rel="canonical" href="${siteUrl}/" />\n  </head>`
        );
      }
      return out;
    },
    closeBundle() {
      if (!siteUrl) return;
      const distDir = fileURLToPath(new URL('./dist', import.meta.url));
      const sitemapPath = resolve(distDir, 'sitemap.xml');
      if (existsSync(sitemapPath)) {
        const xml = readFileSync(sitemapPath, 'utf8').replace(
          /<loc>(\/[^<]*)<\/loc>/g,
          (_m, path: string) => `<loc>${siteUrl}${path}</loc>`
        );
        writeFileSync(sitemapPath, xml, 'utf8');
      }
      const robotsPath = resolve(distDir, 'robots.txt');
      if (existsSync(robotsPath)) {
        const robots = readFileSync(robotsPath, 'utf8');
        if (!robots.includes('Sitemap:')) {
          writeFileSync(
            robotsPath,
            `${robots.trimEnd()}\nSitemap: ${siteUrl}/sitemap.xml\n`,
            'utf8'
          );
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), rtjSeoAbsoluteUrlsPlugin()],
  server: {
    port: 5842,
    strictPort: true,
  },
  preview: {
    port: 4842,
    strictPort: true,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          convex: [
            'convex/react',
            '@convex-dev/auth/react',
            '@convex-dev/auth/methods/google/react',
          ],
          icons: ['lucide-react'],
          sanitizer: ['dompurify'],
        },
      },
    },
  },
});
