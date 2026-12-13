import React, { useState } from 'react';

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
}

/**
 * Renders user avatar image with referrerPolicy="no-referrer" (required for
 * Google profile photos) and falls back cleanly to an uppercase initial.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({ src, name }) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanSrc = (src || '').trim();
  const initial = (name || 'T').trim().charAt(0).toUpperCase() || 'T';

  if (!cleanSrc || failedSrc === cleanSrc) {
    return <>{initial}</>;
  }

  return (
    <img
      src={cleanSrc}
      alt={initial}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(cleanSrc)}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        borderRadius: 'inherit',
        display: 'block',
      }}
    />
  );
};
