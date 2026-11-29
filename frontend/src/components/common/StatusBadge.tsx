import React from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { TranslationKey } from '../../i18n/translations';

interface StatusBadgeProps {
  status: string;
  className?: string;
}

const statusKeyMap: Record<string, TranslationKey> = {
  PENDING: 'statusPending',
  ACCEPTED: 'statusAccepted',
  ON_THE_WAY: 'statusOnTheWay',
  IN_PROGRESS: 'statusInProgress',
  COMPLETED: 'statusCompleted',
  CANCELLED: 'statusCancelled',
  REJECTED: 'statusRejected',
  FAILED: 'statusFailed',
  DISPUTED: 'statusDisputed',
  APPROVED: 'statusApproved',
  PAID: 'statusPaid',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, className = '' }) => {
  const { t } = useLanguage();

  const getStyle = () => {
    switch (status) {
      case 'PENDING':
        return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20';
      case 'ACCEPTED':
        return 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20';
      case 'ON_THE_WAY':
        return 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/20';
      case 'IN_PROGRESS':
        return 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20';
      case 'COMPLETED':
      case 'APPROVED':
      case 'PAID':
        return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20';
      case 'CANCELLED':
      case 'REJECTED':
      case 'FAILED':
        return 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20';
      case 'DISPUTED':
        return 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30';
      default:
        return 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border-slate-500/20';
    }
  };

  const formatStatus = (s: string) => {
    const key = statusKeyMap[s];
    if (key) {
      return t(key);
    }
    const formatted = s.replace(/_/g, ' ').toLowerCase();
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${getStyle()} ${className}`}
    >
      <span className="w-1.5 h-1.5 mr-1.5 rounded-full bg-current opacity-80" />
      {formatStatus(status)}
    </span>
  );
};
