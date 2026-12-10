// Uji asap: buka hasil build (npm run preview) di Chrome atau Edge, tunggu 3 detik, simpan smoke.png.
// Keluar dengan kode 1 jika ada console.error atau pageerror.
import { chromium } from 'playwright';

const URL = process.env.SMOKE_URL ?? 'http://localhost:4173';

async function launch() {
  try {
    return await chromium.launch({ channel: 'chrome' });
  } catch {
    return await chromium.launch({ channel: 'msedge' });
  }
}

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

try {
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'smoke.png' });
} catch (e) {
  errors.push(String(e));
}
await browser.close();

if (errors.length > 0) {
  console.error(`Uji asap gagal (${errors.length} galat):`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log('Uji asap lolos. Tangkapan layar: smoke.png');
