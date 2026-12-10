import { useEffect } from 'react';

interface Props { title: string; doc: string | null; error?: string; onClose: () => void }

/** Jendela pratinjau hasil agent. iframe sandbox="" tanpa izin apa pun: skrip, formulir, dan navigasi mati. */
export function PreviewModal({ title, doc, error, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="card modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" onClick={onClose}>Tutup</button>
        </div>
        {error ? <p className="reason">{error}</p>
          : doc === null ? <p className="mute">Memuat pratinjau…</p>
          : <iframe sandbox="" srcDoc={doc} title={title} />}
      </div>
    </div>
  );
}
