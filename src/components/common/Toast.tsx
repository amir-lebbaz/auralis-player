import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[80] flex flex-col gap-2 max-w-[calc(100vw-2rem)] sm:max-w-sm pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#15151B]/95 backdrop-blur-md border border-white/12 shadow-2xl text-sm text-[#F5F5F7]"
        >
          {t.tone === 'success' && <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />}
          {t.tone === 'error' && <AlertCircle size={16} className="text-rose-400 shrink-0" />}
          {t.tone === 'info' && <Info size={16} className="text-[var(--accent)] shrink-0" />}
          <span className="flex-1 min-w-0 break-words bidi-text" dir="auto">
            {t.message}
          </span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="text-[#8E8E98] hover:text-white p-0.5 rounded transition-colors"
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};
