import React, { useRef, useState } from 'react';
import { Camera, Link as LinkIcon, Trash2, X } from 'lucide-react';
import { authService } from '../../services/auth.service';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { UserAvatar } from './UserAvatar';

interface ProfilePhotoModalProps {
  isOpen: boolean;
  onClose: () => void;
  name: string;
  avatarUrl?: string | null;
  onUpdated?: () => Promise<void> | void;
}

export const ProfilePhotoModal: React.FC<ProfilePhotoModalProps> = ({
  isOpen,
  onClose,
  name,
  avatarUrl,
  onUpdated,
}) => {
  const { refreshUser } = useAuth();
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const syncAfterChange = async () => {
    await refreshUser();
    if (onUpdated) await onUpdated();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUpdating(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      await authService.updateMyAvatar(fd);
      await syncAfterChange();
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Failed to upload profile picture.');
    } finally {
      setUpdating(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setUpdating(true);
    setError(null);
    try {
      await authService.updateMyAvatar({ avatarUrl: urlInput.trim() });
      await syncAfterChange();
      setUrlInput('');
      setShowUrlInput(false);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Failed to update photo URL.');
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async () => {
    setUpdating(true);
    setError(null);
    try {
      await authService.deleteMyAvatar();
      await syncAfterChange();
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Failed to delete photo.');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative my-auto bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 border border-slate-200 dark:border-white/10 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />

        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isBn ? 'প্রোফাইল ছবি' : 'Profile Picture'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs">
            {error}
          </div>
        )}

        <div className="flex justify-center">
          <UserAvatar
            name={name}
            avatarUrl={avatarUrl}
            className="w-48 h-48 sm:w-64 sm:h-64 rounded-2xl text-4xl shadow-md ring-1 ring-slate-200 dark:ring-white/10"
          />
        </div>

        {showUrlInput && (
          <form onSubmit={handleUrlSubmit} className="flex gap-2">
            <input
              type="url"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/photo.jpg"
              className="flex-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
            <button type="submit" disabled={updating} className="btn-primary !py-1.5 !px-3 text-xs">
              {isBn ? 'সেভ' : 'Save'}
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            disabled={updating}
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary !py-2 !px-2 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{isBn ? 'নতুন ছবি' : 'Add New'}</span>
          </button>
          <button
            type="button"
            disabled={updating}
            onClick={() => setShowUrlInput((prev) => !prev)}
            className="btn-secondary !py-2 !px-2 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <LinkIcon className="w-3.5 h-3.5" />
            <span>{isBn ? 'লিংক' : 'URL'}</span>
          </button>
          <button
            type="button"
            disabled={updating || !avatarUrl}
            onClick={handleDelete}
            className="py-2 px-2 rounded-xl border border-rose-300 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isBn ? 'মুছুন' : 'Delete'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
