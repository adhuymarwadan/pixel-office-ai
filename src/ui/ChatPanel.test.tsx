// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatPanel } from './ChatPanel';
import type { ChatMsg } from './store';

afterEach(cleanup);

const msg = (id: string, from: ChatMsg['from'], text: string): ChatMsg => ({ type: 'chat_message', id, from, text, attachments: [] });

describe('ChatPanel', () => {
  it('Enter mengirim teks yang dirapikan lalu mengosongkan kotak', async () => {
    const onSend = vi.fn();
    render(<ChatPanel messages={[]} check={{ ok: true }} onSend={onSend} />);
    const box = screen.getByRole('textbox');
    await userEvent.type(box, '  halo  {Enter}');
    expect(onSend).toHaveBeenCalledWith('halo');
    expect((box as HTMLTextAreaElement).value).toBe('');
  });

  it('Shift+Enter membuat baris baru, tombol Kirim mengirim', async () => {
    const onSend = vi.fn();
    render(<ChatPanel messages={[]} check={{ ok: true }} onSend={onSend} />);
    await userEvent.type(screen.getByRole('textbox'), 'baris satu{Shift>}{Enter}{/Shift}baris dua');
    expect(onSend).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Kirim' }));
    expect(onSend).toHaveBeenCalledWith('baris satu\nbaris dua');
  });

  it('nonaktif dengan alasan bila tidak bisa menerima', () => {
    render(<ChatPanel messages={[]} check={{ ok: false, reason: 'Sedang istirahat' }} onSend={() => {}} />);
    expect(screen.getByRole('textbox')).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Kirim' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Sedang istirahat')).toBeTruthy();
  });

  it('menampilkan nama pengirim', () => {
    render(<ChatPanel messages={[msg('c1', 'user', 'buat poster'), msg('c2', 'alex', 'Siap!')]} check={{ ok: true }} onSend={() => {}} />);
    expect(screen.getByText('Anda')).toBeTruthy();
    expect(screen.getByText('Alex')).toBeTruthy();
    expect(screen.getByText('buat poster')).toBeTruthy();
  });

  it('kotak teks dibatasi 500 karakter', () => {
    render(<ChatPanel messages={[]} check={{ ok: true }} onSend={() => {}} />);
    expect(screen.getByRole('textbox').getAttribute('maxlength')).toBe('500');
  });
});
