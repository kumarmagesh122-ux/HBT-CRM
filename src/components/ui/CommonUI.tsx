import React from 'react';
import { CheckCircle2, AlertTriangle, Clock, AlertCircle, X } from 'lucide-react';
import { Language, RecordStatus } from '../../types/hbt';
import { t } from '../../i18n/translations';

export const StatusBadge: React.FC<{
  status: RecordStatus | 'Reversed';
  language?: Language;
}> = ({ status, language = 'en' }) => {
  const styles: Record<string, string> = {
    Pending: 'bg-amber-50 text-amber-800 border-amber-200',
    Approved: 'bg-[#E6F6F7] text-[#146C73] border-[#A7E1E5]',
    Completed: 'bg-[#E6F6F7] text-[#102A43] border-[#269DA5]',
    Overdue: 'bg-red-50 text-red-800 border-red-200',
    Reversed: 'bg-slate-100 text-slate-600 border-slate-300 line-through',
  };

  const icons: Record<string, React.ReactNode> = {
    Pending: <Clock className="w-3.5 h-3.5" />,
    Approved: <CheckCircle2 className="w-3.5 h-3.5" />,
    Completed: <CheckCircle2 className="w-3.5 h-3.5" />,
    Overdue: <AlertCircle className="w-3.5 h-3.5" />,
    Reversed: <AlertTriangle className="w-3.5 h-3.5" />,
  };

  const labelKey = `status_${status}` as
    | 'status_Pending'
    | 'status_Approved'
    | 'status_Completed'
    | 'status_Overdue'
    | 'status_Reversed';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
        styles[status] || styles.Pending
      }`}
    >
      {icons[status]}
      <span>{t(language, labelKey)}</span>
    </span>
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ children, className = '', title, subtitle, action }) => (
  <div className={`hbt-glass-card rounded-xl ${className}`}>
    {(title || action) && (
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-200/70">
        <div>
          {title && <h3 className="text-base font-bold text-[#102A43]">{title}</h3>}
          {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
    )}
    <div className="p-5">{children}</div>
  </div>
);

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  message: string;
  details?: Array<{ label: string; value: string }>;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  message,
  details,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/45 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white/95 backdrop-blur-xl rounded-xl border border-white/80 shadow-2xl max-w-md w-full overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className={`w-5 h-5 ${danger ? 'text-red-600' : 'text-[#269DA5]'}`} />
            <h3 className="text-lg font-bold text-[#102A43]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#102A43] hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-700">{message}</p>
          {details && details.length > 0 && (
            <div className="bg-[#F5F7F9] rounded-lg p-3.5 space-y-2 border border-slate-200">
              {details.map((item) => (
                <div key={item.label} className="flex justify-between text-sm gap-3">
                  <span className="text-slate-600">{item.label}</span>
                  <span className="font-semibold text-[#102A43] text-right">{item.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-3 px-5 py-4 bg-[#F5F7F9] border-t border-slate-100">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-lg border border-[#102A43]/30 bg-white text-[#102A43] font-semibold text-sm hover:bg-slate-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-5 py-2.5 rounded-lg font-semibold text-sm text-white transition-colors ${
              danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#269DA5] hover:bg-[#1E7F86]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="text-center py-10 px-4 border border-dashed border-slate-300 rounded-xl bg-white">
    <div className="mx-auto w-12 h-12 rounded-full bg-[#F5F7F9] border border-slate-200 flex items-center justify-center text-[#102A43] mb-3">
      {icon}
    </div>
    <h4 className="text-base font-semibold text-[#102A43]">{title}</h4>
    <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
