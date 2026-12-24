import React from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  items?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  description,
  items,
  confirmLabel = 'Confirm & Update',
  cancelLabel = 'Cancel',
  tone = 'primary',
  isBusy = false,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-t-2xl border border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:rounded-xl sm:pb-0">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:gap-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                tone === 'danger' ? 'bg-rose-50 text-rose-700' : 'bg-[#EBF1FA] text-[#0B2545]'
              }`}
            >
              {tone === 'danger' ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5 text-[#C9971C]" />
              )}
            </div>
            <div>
              <h2 id="confirm-modal-title" className="text-base font-semibold text-[#0B2545]">
                {title}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#133A6E] disabled:opacity-50"
            aria-label="Close confirmation dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {items && items.length > 0 && (
          <div className="px-5 py-3 sm:px-6">
            <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 sm:max-h-56">
              <ul className="space-y-1.5 font-mono text-xs text-slate-700">
                {items.slice(0, 40).map((item, idx) => (
                  <li key={`${item}-${idx}`} className="break-words border-b border-slate-200/70 pb-1.5 last:border-b-0 last:pb-0">
                    {item}
                  </li>
                ))}
                {items.length > 40 && (
                  <li className="pt-1 text-slate-500">
                    ...and {items.length - 40} more item(s)
                  </li>
                )}
              </ul>
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5 sm:px-6">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="w-full whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#133A6E] disabled:opacity-50 sm:w-auto sm:py-2"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isBusy}
            className={`w-full whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 sm:w-auto sm:py-2 ${
              tone === 'danger'
                ? 'bg-rose-700 hover:bg-rose-800 focus-visible:outline-rose-700'
                : 'bg-[#0B2545] hover:bg-[#133A6E] focus-visible:outline-[#0B2545]'
            }`}
          >
            {isBusy ? 'Updating Sheet...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
