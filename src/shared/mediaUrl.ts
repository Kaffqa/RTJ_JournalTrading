const RAW_CDN_BASE =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_MEDIA_CDN_URL || '';

export const MEDIA_BG_BASE = RAW_CDN_BASE.trim()
  ? RAW_CDN_BASE.trim().replace(/\/+$/, '')
  : '/media/bg';

export function getMediaBgUrl(filename: string): string {
  const clean = filename.replace(/^\/+/, '');
  return `${MEDIA_BG_BASE}/${clean}`;
}
