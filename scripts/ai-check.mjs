// Pemeriksaan penerimaan Tahap AI dengan model sungguhan (spec 10.7).
// Jalankan dulu `npm run server` dan `npm run dev:ai`, lalu: node scripts/ai-check.mjs [alamat-vite]
// Skrip ini tidak membaca server/.env. Tangkapan layar hanya berisi browser, disimpan di server/data/ai-check/ (tidak ikut git).
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import WebSocket from 'ws';

const BASE = process.argv[2] ?? 'http://localhost:5180';
const OUT = 'server/data/ai-check/';
const LIMIT_MS = 10 * 60_000;
const ORDERS = [
  { tag: 'landing', text: 'buat website landing page tema pendidikan', preview: 'html' },
  { tag: 'poster', text: 'buat desain poster tema pendidikan', preview: 'svg' },
];

mkdirSync(OUT, { recursive: true });

/** Lompat ke 09:00 lewat WebSocket agar pesanan punya waktu kerja penuh. */
function jumpToNine() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BASE.replace(/^http/, 'ws') + '/ws');
    ws.on('error', reject);
    ws.on('open', () => { ws.send(JSON.stringify({ cmd: 'jump', minute: 540 })); setTimeout(() => { ws.close(); resolve(); }, 500); });
  });
}

const chatMessages = (page) => page.evaluate(() => [...document.querySelectorAll('.chat .msg')].map((m) => ({
  who: m.querySelector('.who')?.textContent ?? '',
  text: m.querySelector('.txt')?.textContent ?? '',
  attachments: [...m.querySelectorAll('.att-title')].map((a) => a.textContent),
})));

async function runOrder(page, order) {
  await jumpToNine();
  await page.waitForTimeout(1500);
  const before = (await chatMessages(page)).length;
  const t0 = Date.now();
  await page.getByRole('textbox').fill(order.text);
  await page.getByRole('textbox').press('Enter');
  const log = [];
  let typingShot = false;
  let seen = before;
  let done = null;
  while (Date.now() - t0 < LIMIT_MS) {
    const msgs = await chatMessages(page);
    for (const m of msgs.slice(seen)) log.push(`${Math.round((Date.now() - t0) / 1000)} dtk ${m.who}: ${m.text.slice(0, 120)}${m.attachments.length ? ` [${m.attachments.length} lampiran]` : ''}`);
    seen = msgs.length;
    if (!typingShot && await page.evaluate(() => [...document.querySelectorAll('.labels *')].some((e) => /Mengetik:/.test(e.textContent ?? '')))) {
      typingShot = true;
      await page.screenshot({ path: `${OUT}${order.tag}-mengetik.png` });
    }
    done = msgs.slice(before).find((m) => /^Ini hasil lengkap|^Pesanan dibatalkan|gagal menyusun|AI belum aktif/.test(m.text));
    if (done) break;
    await page.waitForTimeout(1000);
  }
  const result = { order: order.text, seconds: Math.round((Date.now() - t0) / 1000), log, typingShot, ok: false, problems: [] };
  if (!done) { result.problems.push('tidak selesai dalam 10 menit'); return result; }
  if (!/^Ini hasil lengkap/.test(done.text)) { result.problems.push(`berakhir dengan: ${done.text}`); return result; }
  if (!typingShot) result.problems.push('tidak pernah terlihat "Mengetik:" di kantor');

  // pratinjau terakhir: harus iframe sandbox kosong dengan CSP
  const buttons = page.getByRole('button', { name: 'Pratinjau' });
  if (await buttons.count() === 0) {
    result.problems.push('tidak ada lampiran dengan Pratinjau');
  } else {
    await buttons.last().click();
    const frame = page.locator('.modal iframe');
    await frame.waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1500);
    const sandbox = await frame.getAttribute('sandbox');
    const srcdoc = (await frame.getAttribute('srcdoc')) ?? '';
    if (sandbox !== '') result.problems.push(`atribut sandbox bukan kosong: ${sandbox}`);
    if (!srcdoc.includes("default-src 'none'")) result.problems.push('srcdoc tanpa CSP');
    const kind = /<svg[\s>]/i.test(srcdoc) && !/<html/i.test(srcdoc) ? 'svg' : 'html';
    if (kind !== order.preview) result.problems.push(`pratinjau ${kind}, diharapkan ${order.preview}`);
    result.preview = { kind, chars: srcdoc.length };
    await page.screenshot({ path: `${OUT}${order.tag}-pratinjau.png` });
    await page.getByRole('button', { name: 'Tutup' }).click();
  }
  result.ok = result.problems.length === 0;
  return result;
}

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch({ channel: 'msedge' }));
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push(String(e)));
await page.goto(BASE);
await page.getByRole('textbox').waitFor({ timeout: 20_000 });
await page.waitForTimeout(2000);
const hud = await page.locator('.hud').first().innerText();

const results = [];
for (const order of ORDERS) results.push(await runOrder(page, order));
await browser.close();

console.log(`Bilah atas: ${hud.split('\n').filter((l) => /Biaya AI|AI belum aktif/.test(l)).join(' ') || '(tanpa meter)'}`);
for (const r of results) {
  console.log(`\n${r.ok ? 'LULUS' : 'GAGAL'}: "${r.order}" (${r.seconds} dtk)${r.preview ? `, pratinjau ${r.preview.kind}` : ''}`);
  for (const l of r.log) console.log(`  ${l}`);
  for (const p of r.problems) console.log(`  MASALAH: ${p}`);
}
console.log(`\nGalat konsol: ${consoleErrors.length ? consoleErrors.join(' | ') : 'tidak ada'}`);
console.log(`Tangkapan layar: ${OUT}`);
process.exit(results.every((r) => r.ok) && consoleErrors.length === 0 ? 0 : 1);
