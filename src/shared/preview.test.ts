import { describe, expect, it } from 'vitest';
import { CSP, extractPreview, previewDocument } from './preview';

describe('extractPreview', () => {
  it('blok html menjadi kode tanpa pagar', () => {
    expect(extractPreview('Ini halamannya:\n```html\n<h1>Hai</h1>\n```\nRINGKASAN: x')).toEqual({ kind: 'html', code: '<h1>Hai</h1>' });
  });

  it('blok svg dan svg mentah', () => {
    expect(extractPreview('```svg\n<svg viewBox="0 0 1 1"></svg>\n```')).toEqual({ kind: 'svg', code: '<svg viewBox="0 0 1 1"></svg>' });
    expect(extractPreview('Poster: <svg viewBox="0 0 10 10"></svg> selesai')).toEqual({ kind: 'svg', code: '<svg viewBox="0 0 10 10"></svg>' });
  });

  it('teks biasa tidak punya pratinjau', () => {
    expect(extractPreview('Kebutuhan: judul, menu, kontak.')).toBeNull();
  });
});

describe('previewDocument', () => {
  it('diawali CSP yang menutup semua sumber luar dan skrip', () => {
    const doc = previewDocument({ kind: 'html', code: '<!DOCTYPE html><html><body><script>alert(1)</script>Hai</body></html>' });
    expect(doc.startsWith(`<!DOCTYPE html>\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`)).toBe(true);
    expect(CSP).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:");
    expect(doc).toContain('Hai');
    expect(doc.match(/<!DOCTYPE/gi)).toHaveLength(1);
  });

  it('svg dibungkus body tanpa margin', () => {
    expect(previewDocument({ kind: 'svg', code: '<svg></svg>' })).toContain('<body style="margin:0"><svg></svg></body>');
    // poster harus muat utuh di jendela, bukan selebar penuh lalu terpotong
    expect(previewDocument({ kind: 'svg', code: '<svg></svg>' })).toContain('<style>html,body{height:100%}svg{display:block;width:100%;height:100%}</style>');
  });
});
