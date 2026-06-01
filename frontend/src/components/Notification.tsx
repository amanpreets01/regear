import React, { useEffect } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface NotificationProps {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}

export const Notification: React.FC<NotificationProps> = ({ toast, onDismiss }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, 6000); // 6 seconds auto-dismiss

    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const isError = toast.type === 'error';

  return (
    <div
      role="alert"
      className="notification-banner"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '12px',
        padding: '16px 20px',
        borderRadius: '12px',
        maxWidth: '380px',
        width: '100%',
        boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5)',
        background: isError 
          ? 'linear-gradient(135deg, hsla(354, 80%, 15%, 0.95), hsla(354, 80%, 8%, 0.98))'
          : 'linear-gradient(135deg, hsla(168, 80%, 12%, 0.95), hsla(168, 80%, 6%, 0.98))',
        border: `1px solid ${isError ? 'rgba(239, 68, 68, 0.4)' : 'rgba(16, 185, 129, 0.4)'}`,
        backdropFilter: 'blur(10px)',
        color: '#fff',
        position: 'relative',
        animation: 'slideInRight 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        pointerEvents: 'auto'
      }}
    >
      <div style={{ flexShrink: 0, marginTop: '2px' }}>
        {isError ? (
          <AlertCircle size={20} color="#ef4444" />
        ) : (
          <CheckCircle2 size={20} color="#10b981" />
        )}
      </div>
      
      <div style={{ flexGrow: 1 }}>
        <h4 style={{ margin: '0 0 4px 0', fontSize: '0.95rem', fontWeight: '700' }}>
          {isError ? 'Reservation Failed' : 'Reservation Secured'}
        </h4>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'rgba(255,255,255,0.8)', lineHeight: '1.4' }}>
          {toast.message}
        </p>
      </div>

      <button
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        style={{
          background: 'none',
          border: 'none',
          padding: '4px',
          color: 'rgba(255,255,255,0.5)',
          cursor: 'pointer',
          borderRadius: '4px',
          display: 'inline-flex'
        }}
      >
        <X size={16} />
      </button>
    </div>
  );
};
export default Notification;
