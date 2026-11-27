import React, { useEffect, useRef } from 'react';
import { LuX } from 'react-icons/lu';

const Modal = ({ children, isOpen, onClose, title, description, hideHeader, fullWidth = false, size = 'md', showActionBtn, actionBtnText, actionBtnIcon, onActionClick, actionDisabled, footer }) => {
  const ref = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={`animate-fade-in relative flex flex-col bg-surface border border-line shadow-2xl rounded-xl outline-none ${fullWidth ? 'w-[96vw] h-[94vh]' : `w-full ${widths[size]} max-h-[90vh]`}`}>
        {!hideHeader && (
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-line">
            <div>
              <h3 className="text-base font-semibold text-fg">{title}</h3>
              {description && <p className="text-sm text-muted mt-0.5">{description}</p>}
            </div>
            <button type="button" onClick={onClose} className="btn-ghost p-1.5 -mr-1.5" aria-label="Close"><LuX /></button>
          </div>
        )}
        {hideHeader && <button type="button" onClick={onClose} className="btn-ghost p-1.5 absolute top-3 right-3 z-10" aria-label="Close"><LuX /></button>}
        <div className="px-5 py-4 overflow-y-auto custom-scrollbar flex-1 min-h-0">{children}</div>
        {(showActionBtn || footer) && (
          <div className="px-5 py-3 border-t border-line flex justify-end gap-2">
            {footer}
            {showActionBtn && (
              <button type="button" onClick={onActionClick} disabled={actionDisabled} className="btn-primary">
                {actionBtnIcon}{actionBtnText}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Modal;
