import { useEffect, useRef } from 'react';
import '../../styles/undo-toast.css';

interface UndoToastProps {
  /** Pesan yang ditampilkan; kosong berarti toast disembunyikan. */
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
  /** Lama tombol undo tersedia sebelum toast hilang sendiri (ms). */
  duration?: number;
}

/**
 * Notifikasi kecil setelah data dihapus, lengkap dengan tombol "Urungkan".
 * Toast menutup sendiri setelah `duration` agar tidak menutupi konten terus.
 */
export default function UndoToast({
  message,
  onUndo,
  onDismiss,
  duration = 10000,
}: UndoToastProps) {
  const dismissRef = useRef(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  });

  useEffect(() => {
    if (!message) return;

    const timer = window.setTimeout(() => dismissRef.current(), duration);
    return () => window.clearTimeout(timer);
  }, [duration, message]);

  if (!message) return null;

  return (
    <div className="undo-toast" role="status" aria-live="polite">
      <p>{message}</p>
      <button className="undo-toast__action" type="button" onClick={onUndo}>
        Urungkan
      </button>
      <button
        className="undo-toast__close"
        type="button"
        aria-label="Tutup notifikasi"
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
}
