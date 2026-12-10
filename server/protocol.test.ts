import { describe, expect, it } from 'vitest';
import { parseCmd } from './protocol';

describe('parseCmd', () => {
  it('menerima perintah yang sah', () => {
    expect(parseCmd('{"cmd":"jump","minute":720}')).toEqual({ cmd: 'jump', minute: 720 });
    expect(parseCmd('{"cmd":"pause","value":true}')).toEqual({ cmd: 'pause', value: true });
    expect(parseCmd('{"cmd":"restart"}')).toEqual({ cmd: 'restart' });
    expect(parseCmd('{"cmd":"order","id":"apk"}')).toEqual({ cmd: 'order', id: 'apk' });
  });

  it('merapikan teks chat', () => {
    expect(parseCmd('{"cmd":"chat","text":"  halo  "}')).toEqual({ cmd: 'chat', text: 'halo' });
  });

  it('menolak bentuk yang salah', () => {
    for (const raw of [
      '{"cmd":"jump","minute":5000}', 'bukan json', '{"cmd":"chat","text":"   "}',
      JSON.stringify({ cmd: 'chat', text: 'a'.repeat(501) }), '{"cmd":"order","id":"x"}',
      '{"cmd":"pause","value":"ya"}', 'null', '[]', '{"cmd":"hapus"}',
    ]) expect(parseCmd(raw), raw).toBeNull();
  });
});
