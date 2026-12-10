import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ROSTER } from '../sim/roster';
import type { AcceptCheck } from '../sim/types';
import type { ChatMsg } from './store';

interface Props { messages: ChatMsg[]; check: AcceptCheck; onSend: (text: string) => void }

const MAX = 500;
const nameOf = (from: ChatMsg['from']) => (from === 'user' ? 'Anda' : ROSTER.find((d) => d.id === from)?.name ?? from);

/** Chat pemilik dengan kantor: permintaan dikirim ke CEO, balasan dan hasil muncul di sini. */
export function ChatPanel({ messages, check, onSend }: Props) {
  const [text, setText] = useState('');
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
    </div>
  );
}
