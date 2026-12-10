import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { extractPreview, previewDocument } from '../shared/preview';
import { ROSTER } from '../sim/roster';
import type { AcceptCheck, Attachment } from '../sim/types';
import { PreviewModal } from './PreviewModal';
import type { ChatMsg } from './store';

interface Props { messages: ChatMsg[]; check: AcceptCheck; onSend: (text: string) => void }

const MAX = 500;
export const resultUrl = (id: string) => `/api/results/${encodeURIComponent(id)}`;
const nameOf = (from: ChatMsg['from']) => (from === 'user' ? 'Anda' : ROSTER.find((d) => d.id === from)?.name ?? from);

/** Chat pemilik dengan kantor: permintaan dikirim ke CEO, balasan dan hasil muncul di sini. */
export function ChatPanel({ messages, check, onSend }: Props) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<{ title: string; doc: string | null; error?: string } | null>(null);
  const closePreview = useCallback(() => setPreview(null), []);

  const openPreview = async (a: Attachment) => {
    setPreview({ title: a.title, doc: null });
    try {
      const res = await fetch(resultUrl(a.resultId));
      if (!res.ok) throw new Error();
      const p = extractPreview(await res.text());
      setPreview(p ? { title: a.title, doc: previewDocument(p) } : { title: a.title, doc: null, error: 'Hasil ini tidak punya pratinjau.' });
    } catch {
      setPreview({ title: a.title, doc: null, error: 'Hasil tidak bisa dimuat.' });
    }
  };
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.scrollTo?.({ top: list.current.scrollHeight }); }, [messages.length]);

  const send = () => {
    const t = text.trim();
    if (!check.ok || !t) return;
    onSend(t);
    setText('');
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  return (
    <div className="card chat">
      <h3>Chat dengan kantor</h3>
      <div className="msgs" ref={list}>
        {messages.length === 0 && <p className="mute small">Belum ada pesan. Tulis permintaan Anda di bawah.</p>}
        {messages.map((m) => (
          <div key={m.id} className={m.from === 'user' ? 'msg mine' : 'msg'}>
            <span className="who">{nameOf(m.from)}</span>
            <span className="txt">{m.text}</span>
            {m.attachments.map((a) => (
              <span key={a.resultId} className="att">
                <span className="att-title">{a.title}</span>
                {a.preview && <button type="button" onClick={() => void openPreview(a)}>Pratinjau</button>}
                <a href={resultUrl(a.resultId)} target="_blank" rel="noopener">Buka teks</a>
              </span>
            ))}
          </div>
        ))}
      </div>
      <textarea
        value={text} maxLength={MAX} rows={2} disabled={!check.ok}
        placeholder="Tulis permintaan, misalnya: buat landing page tema pendidikan"
        onChange={(e) => setText(e.target.value)} onKeyDown={onKey}
      />
      <div className="send">
        {!check.ok && <span className="reason">{check.reason}</span>}
        <button type="button" className="primary" disabled={!check.ok} onClick={send}>Kirim</button>
      </div>
      {preview && <PreviewModal title={preview.title} doc={preview.doc} error={preview.error} onClose={closePreview} />}
    </div>
  );
}
