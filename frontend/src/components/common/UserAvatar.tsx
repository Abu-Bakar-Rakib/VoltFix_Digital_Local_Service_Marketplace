import React, { useState, useEffect } from 'react';

interface UserAvatarProps {
  name?: string;
  avatarUrl?: string | null;
  className?: string;
}

export const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatarUrl,
  className = 'w-7 h-7 rounded-lg text-xs',
}) => {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [avatarUrl]);

  const isValidCustomPhoto =
    avatarUrl &&
    !avatarUrl.includes('avatar-rakib') &&
    !avatarUrl.includes('dicebear') &&
    (avatarUrl.startsWith('http') || avatarUrl.startsWith('data:') || avatarUrl.startsWith('/uploads/'));

  if (isValidCustomPhoto && !imageFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'User'}
        onError={() => setImageFailed(true)}
        className={`${className} object-cover bg-slate-100 dark:bg-slate-800 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${className} bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono font-bold flex items-center justify-center border border-slate-200/80 dark:border-white/10 shrink-0 select-none`}
      title={name || 'User'}
    >
      {getInitials(name)}
    </div>
  );
};
