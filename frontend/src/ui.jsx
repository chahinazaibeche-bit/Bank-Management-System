import { useEffect } from 'react';

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

export const Stat = ({ label, value, tone = '' }) => (
  <div className={`stat ${tone}`}>
    <div className="label">{label}</div>
    <div className="value num">{value}</div>
  </div>
);

export const Badge = ({ tone = '', children }) => <span className={`badge ${tone}`}>{children}</span>;

export function PageHead({ title, subtitle, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}

export const Loading = ({ error }) =>
  error ? <div className="alert alert-error">{error}</div> : <div className="loading">Loading…</div>;

export const Empty = ({ children }) => <div className="empty">{children}</div>;

/** Confirmation dialog used instead of window.confirm. */
export function Confirm({ title, message, confirmLabel = 'Delete', onConfirm, onClose, busy }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p style={{ marginBottom: 18 }}>{message}</p>
      <div className="modal-foot">
        <button onClick={onClose}>Cancel</button>
        <button className="btn-solid-danger" disabled={busy} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}
