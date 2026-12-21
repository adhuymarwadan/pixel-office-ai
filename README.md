# Pixel Office AI

Kantor virtual 3D bergaya pixel, tempat tim agent AI mengerjakan permintaan Anda. Tulis permintaan di chat, CEO menyusun rencana dan membagi tugas ke agent spesialis, prosesnya terlihat di kantor, lalu hasilnya dikirim ke chat.

![Agent AI mengerjakan pesanan landing page di kantor virtual](docs/images/kantor-bekerja.png)

## Fitur

- **Pesanan lewat chat**: CEO menyusun rencana, lalu agent riset, UI/UX, frontend, desain grafis, dan QA bekerja berurutan.
- **Kantor yang hidup**: 10 karakter staf dengan jadwal kerja, istirahat, dan rapat harian. Mereka berjalan sendiri dengan pencarian jalur A*.
- **Pratinjau aman**: halaman web dan poster buatan agent dibuka di iframe sandbox, tanpa menjalankan skrip.
- **Kendali biaya**: antrean dengan batas permintaan, percobaan ulang, model cadangan, dan batas biaya.
- **Dua mode**: mode lokal berjalan tanpa AI dan tanpa kunci; mode AI memakai model lewat API yang kompatibel dengan OpenAI.

| Contoh landing page buatan agent | Contoh poster buatan agent |
|---|---|
| ![Contoh landing page buatan agent](docs/images/hasil-landing-page.png) | ![Contoh poster buatan agent](docs/images/hasil-poster.png) |

![Rapat harian di kantor virtual](docs/images/rapat-harian.png)

## Teknologi

TypeScript, React, Three.js, Vite, Node.js, WebSocket (`ws`), Vitest, dan Playwright.

## Mode lokal (tanpa AI)

1. Pasang: `npm install`
2. Jalankan: `npm run dev` lalu buka alamat yang muncul di terminal
3. Build statis: `npm run build` (hasil di folder `dist/`, bisa dibuka dengan `npm run preview`)
4. Tes: `npm test`

## Mode AI

Di mode AI, kantor berjalan di server lokal dan agent dikerjakan oleh model AI. Tulis permintaan di panel **Chat dengan kantor**, misalnya "buat landing page tema pendidikan" atau "buat poster bertema pendidikan". CEO menyusun rencana, prosesnya terlihat di kantor, lalu hasilnya dikirim ke chat dan bisa dibuka lewat tombol **Pratinjau**.

1. Salin `server/.env.example` menjadi `server/.env`.
2. Isi `AI_API_KEY` di `server/.env` dengan kunci Anda sendiri. Tulis kunci hanya di `server/.env` (file ini diabaikan git). Jangan tulis di `server/.env.example`, jangan dibagikan, dan jangan di-commit.
3. Jalankan server kantor: `npm run server`
4. Di terminal lain jalankan `npm run dev:ai`, lalu buka alamat yang dicetak Vite.

Catatan:
- Bawaannya memakai model gratis OrcaRouter (`orcarouter/free`). Model gratis kadang penuh; CEO akan memberi tahu berapa lama harus menunggu. Untuk hasil yang lebih stabil, pakai model berbayar atau isi `AI_MODEL_FALLBACK` di `server/.env`.
- **Model gratis jangan dipakai untuk data pribadi**: isi pesanan bisa dipakai penyedia untuk melatih model.
- Biaya AI tampil di bilah atas. Bila total biaya atau biaya hari ini mencapai `AI_BUDGET_USD` / `AI_DAILY_BUDGET_USD`, sistem berhenti memanggil model.
- Hasil kerja agent tersimpan di `server/data/results/` dan catatan biaya di `server/data/costs.json`. Keduanya tidak ikut git.
- Server hanya bisa diakses dari komputer ini (127.0.0.1:8787).
- Model gratis OpenRouter sering berpikir panjang sebelum menjawab; isi `AI_REASONING_EFFORT=low` agar hasilnya tidak terpotong.
- Pemeriksaan penerimaan dengan model sungguhan: jalankan `npm run server` dan `npm run dev:ai`, lalu `node scripts/ai-check.mjs <alamat-vite>`. Skrip mengirim satu pesanan landing page dan satu poster, lalu menyimpan tangkapan layar di `server/data/ai-check/`. Satu putaran memakai sekitar 10 permintaan model.
