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
    <div className="modal-backdrop" onClick={handleBackdropClick}>
      <div
        ref={dialogRef}
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Close dialog"
          >
            ×
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
