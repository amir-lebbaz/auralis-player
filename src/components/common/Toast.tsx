import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed end-4 z-[80] flex flex-col gap-2 max-w-[calc(100vw-2rem)] sm:max-w-sm pointer-events-none"
      style={{ top: 'max(1rem, env(safe-area-inset-top, 0px))' }}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)]/95 backdrop-blur-md border border-[var(--border-strong)] shadow-2xl text-sm text-[var(--text-primary)]"
        >
          {t.tone === 'success' && <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />}
          {t.tone === 'error' && <AlertCircle size={16} className="text-rose-400 shrink-0" />}
          {t.tone === 'info' && <Info size={16} className="text-[var(--accent)] shrink-0" />}
          <span className="flex-1 min-w-0 break-words bidi-text" dir="auto">
            {t.message}
          </span>
          {t.actionLabel && t.onAction && (
            <button
              type="button"
              onClick={() => {
                t.onAction?.();
                dismissToast(t.id);
              }}
              className="shrink-0 min-h-[32px] px-2.5 rounded-lg text-xs font-semibold text-[var(--accent)] bg-[rgba(var(--accent-rgb),0.12)] hover:bg-[rgba(var(--accent-rgb),0.22)] transition-colors cursor-pointer"
            >
              {t.actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="text-[var(--text-secondary)] hover:text-white p-1.5 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg transition-colors cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};
