import { useEffect, useId, useRef } from 'react';

export default function Modal({ title, onClose, children, returnFocusRef }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    previousFocusRef.current = document.activeElement;

    const dialog = dialogRef.current;
    if (dialog) {
      const body = dialog.querySelector('.modal-body');
      const firstTarget = body?.querySelector(
        'input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
      ) || body?.querySelector('button:not([disabled])') || dialog;
      firstTarget.focus();
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const target = returnFocusRef?.current || previousFocusRef.current;
      if (target && typeof target.focus === 'function') {
        target.focus();
      }
    };
  }, [returnFocusRef]);

  function handleBackdropClick(event) {
    if (event.target === event.currentTarget) {
      onCloseRef.current();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-900/40 p-4 backdrop-blur-xs animate-backdrop-in sm:items-center"
      onClick={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        className="card w-full max-w-lg shadow-xl ring-1 ring-slate-900/5 outline-none animate-modal-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 py-2 pr-2 pl-5">
          <h2 id={titleId} className="text-base font-semibold text-slate-900">
            {title}
          </h2>
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-lg text-xl leading-none text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className="modal-body p-5">{children}</div>
      </div>
    </div>
  );
}
