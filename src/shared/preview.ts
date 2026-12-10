/** Mengambil pratinjau HTML/SVG dari hasil agent. Murni: dipakai server dan browser. */
export type Preview = { kind: 'html' | 'svg'; code: string };

/** Pratinjau tidak boleh memuat skrip atau sumber luar apa pun (spec 10.6, 10.9). */
export const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";

export function extractPreview(text: string): Preview | null {
  // blok tertutup; bila jawaban terpotong batas token, blok terbuka sampai akhir teks
  const block = /```(html|svg)[^\n]*\n([\s\S]*?)```/i.exec(text) ?? /```(html|svg)[^\n]*\n([\s\S]*\S[\s\S]*)$/i.exec(text);
  const raw = /<svg[\s>][\s\S]*?<\/svg>/i.exec(text);
  if (block && (!raw || block.index <= raw.index)) {
    return { kind: block[1].toLowerCase() as Preview['kind'], code: block[2].trim() };
  }
  return raw ? { kind: 'svg', code: raw[0] } : null;
}

/** Dokumen lengkap untuk <iframe sandbox="" srcdoc>; CSP diletakkan paling awal agar tidak bisa dilonggarkan. */
export function previewDocument(p: Preview): string {
  const head = `<!DOCTYPE html>\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n`;
  if (p.kind === 'svg') return `${head}<style>html,body{height:100%}svg{display:block;width:100%;height:100%}</style>\n<body style="margin:0">${p.code}</body>`;
  return head + p.code.replace(/^\s*<!doctype[^>]*>/i, '');
}
