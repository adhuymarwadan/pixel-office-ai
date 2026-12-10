# Pixel Office AI v1: Kantor 3D yang Hidup

Tanggal: 2026-12-09
Status: menunggu persetujuan pemilik proyek (diperbarui 2026-12-10: ditambah bagian 10, Tahap AI)
Acuan visual: kanvas "Pixel Office AI - Opsi Denah Kantor" (artboard Denah B diperluas dan Desain karakter) dan prototipe 3D sekali pakai yang sudah disetujui.

Keterangan: bagian bertanda **[Keputusan pemilik]** berasal dari percakapan dengan pemilik proyek. Bagian bertanda **[Keputusan saya]** adalah pilihan penulis desain yang belum dikonfirmasi pemilik dan boleh diubah.

## 1. Tujuan dan alasan

Pixel Office AI adalah kantor virtual di web tempat karakter-karakter AI Agent bekerja. Arah jangka panjangnya adalah software house virtual: customer membawa kebutuhan aplikasi Android (APK), website atau sistem, dan desain, lalu agent mengerjakannya.

Fokus versi 1 adalah **hasil yang bisa ditunjukkan lebih dulu: kantor yang terasa hidup**. **[Keputusan pemilik]** Yang dimaksud hidup:
- agent terlihat sibuk dengan pekerjaan sesuai perannya,
- kantor tahu waktu: jam kerja, jam istirahat, jam pulang,
- agent berdiskusi, mengobrol, dan bercanda,
- tampilan 3D miring, bukan tampak atas, dengan karakter yang jelas terlihat dan aktivitasnya kelihatan.

Versi 1 tidak memakai AI sungguhan. Semua gerak dan obrolan digerakkan skrip dan jadwal. Tujuannya agar demo bisa jalan tanpa server dan tanpa biaya API, sementara bentuk datanya sudah siap diganti dengan AI di tahap berikutnya.

## 2. Goals, non-goals, anti-goals

**Goals versi 1**
1. Satu kantor 3D berisi 10 agent dan 1 customer yang bergerak sesuai jadwal hari kantor yang dipercepat.
2. Klik karakter membuka panel info.
3. Kontrol waktu dan kamera.
4. Tombol "Terima pesanan" yang menjalankan alur pesanan contoh dari lobby sampai serah terima.
5. Pemisahan yang bersih antara mesin simulasi dan tampilan, supaya sumber event bisa diganti ke backend nanti.

**Non-goals versi 1**
- Tidak ada AI sungguhan, backend Laravel, database, login, atau multi-pengguna.
- Tidak ada pesanan yang diketik bebas, chat ke agent, daftar task, atau log aktivitas penuh.
- Tidak ada dukungan layar sentuh atau ponsel yang dioptimalkan.

**Anti-goals** (dianggap gagal walau tampak jalan)
- Karakter bergerak acak tanpa alasan yang terlihat.
- Mesin simulasi bercampur dengan kode tampilan, sehingga sulit diganti sumbernya.
- Tampilan kembali ke bentuk tampak atas atau kotak berwarna polos.
- Demo yang harus diulang manual karena hanya menampilkan satu fase hari.

## 3. Pendekatan yang dipertimbangkan

**Cara menampilkan 3D**
- *Isometrik pixel art di Phaser*: sesuai dokumen awal, tetapi tiap karakter perlu gambar untuk setiap arah dan aktivitas (ratusan frame) dan sudut pandang terkunci. Tidak dipilih.
- *3D sungguhan bergaya pixel/voxel dengan Three.js*: karakter dan perabot dibangun dari kotak, animasi dihitung kode, kamera bisa diputar dan di-zoom. **Dipilih pemilik.**

**Sumber event** (siapa yang menggerakkan kantor)
- *Frontend dulu*: mesin simulasi berjalan di browser dan mengirim event ke tampilan. Backend menyusul di Fase 2 dengan mengganti sumber event. **[Keputusan saya]** Dipilih karena sasaran sekarang adalah kantor yang hidup dan cepat terlihat.
- *Full stack dari awal*: Laravel + PostgreSQL + Reverb sejak awal. Ditunda karena menuntut tiga komponen siap sebelum satu karakter bergerak.

## 4. Isi kantor

### 4.1 Denah
Enam ruangan dan lobby, sesuai artboard "Denah B diperluas":

| Ruangan | Isi |
|---|---|
| Ruang Teknologi | 4 meja: Alex, Rina, Bima, Raka |
| Studio Desain | 2 meja: Sarah, Laras, papan inspirasi |
| Riset dan Mutu | 2 meja: Michael, David, rak buku |
| Ruang Manajemen | meja CEO dan Maya (HRD), tanaman |
| Ruang Rapat | meja besar dengan 8 kursi, papan tulis |
| Ruang Istirahat | sofa, meja kopi, meja bundar, konter pantry, tanaman |
| Lobby | meja PESANAN, sofa tunggu, tanaman, pintu masuk |

Ruangan dihubungkan pintu seperti pada artboard. Dinding hanya dibuat di sisi belakang dan kiri agar bagian dalam terlihat. Penempatan tepat tiap perabot diserahkan ke pembangun, dengan acuan bentuk pada artboard dan prototipe.

### 4.2 Karakter
Sepuluh agent dan satu customer, dibangun dari kotak: kepala besar, garis tepi gelap, warna kontras. **[Keputusan pemilik]** Warna dan benda khas mengikuti artboard "Desain karakter".

| Karakter | Peran | Warna baju | Benda khas |
|---|---|---|---|
| CEO | Penerima pesanan dan pembagi tugas | navy | dasi emas, map |
| Maya | HRD, pengelola agent | oranye | kartu pegawai, papan jepit |
| Alex | Frontend | biru | headset, laptop |
| Rina | Backend | abu gelap | logo terminal, server kecil |
| Bima | Mobile (APK) | teal | rambut jabrik, ponsel |
| Raka | DevOps | merah | kupluk, kunci inggris |
| Sarah | UI/UX Designer | pink | beret, tablet gambar |
| Laras | Graphic Designer | kuning | cipratan cat, kuas |
| Michael | Researcher dan analis | hijau | kacamata, buku catatan |
| David | QA Tester | ungu | topi, tanda centang, kaca pembesar |
| Customer | Pemesan (tamu) | abu-abu | koper |

Nama Maya, Rina, Bima, Raka, dan Laras adalah usulan dan mudah diganti.

### 4.3 Gaya tampilan
- Kamera ortografis miring seperti diorama. Pengguna bisa memutar (dibatasi supaya sisi terbuka selalu menghadap kamera), dan zoom. Nilai awal mengikuti prototipe.
- Render beresolusi rendah lalu diperbesar tanpa penghalusan agar tampak pixel. Ada pilihan untuk mematikannya.
- Semua model dan tekstur dibuat dari kode. Tidak memakai aset eksternal, Aseprite, atau Tiled.
- Nama dan aktivitas ditampilkan di papan kecil di atas kepala. Obrolan tampil sebagai balon bicara.

### 4.4 Hari kantor
Satu hari kantor dipercepat. **[Keputusan pemilik]** **[Keputusan saya]** Lamanya default sekitar 10 menit dunia nyata dan bisa diubah lewat satu konstanta (prototipe memakai sekitar 2 menit hanya agar mudah dicoba). Kurun jamnya 08:00 sampai 17:00. Customer hanya muncul saat ada pesanan.

| Jam kantor | Kegiatan |
|---|---|
| 08:00 | datang lewat pintu lobby, jalan ke meja masing-masing |
| 09:00 sampai 12:00 | bekerja, selang-seling berpikir, sesekali berdiskusi dua orang |
| 12:00 sampai 13:00 | semua ke ruang istirahat, mengobrol dan bercanda |
| 13:00 sampai 15:00 | bekerja |
| 15:00 sampai 15:30 | rapat singkat di ruang rapat |
| 15:30 sampai 17:00 | bekerja |
| 17:00 | semua pulang lewat pintu lobby, hari berikutnya mulai lagi 08:00 |

Maya (HRD) mengumumkan jam istirahat dengan berkeliling sebelum 12:00 dan menyambut pagi di lobby. **[Keputusan saya]**

### 4.5 Aktivitas per peran (saat bekerja)
Alex mengetik kode tampilan. Rina mengetik lalu memeriksa log. Bima mengetik sambil menguji di ponsel. Raka menyiapkan peluncuran. Sarah menggambar di tablet. Laras melukis dan menata warna. Michael membaca dan mencatat. David memeriksa layar dengan kaca pembesar lalu mencentang. CEO membaca map dan berkeliling. Maya mencatat di papan jepit.

Tiap agent juga punya aktivitas pendamping: berpikir (tangan ke kepala), berdiskusi (berdiri berhadapan di meja salah satunya), dan merayakan saat tugas selesai.

### 4.6 Obrolan
Skrip kalimat pendek berbahasa Indonesia, bernada santai dan bercanda, tentang pekerjaan masing-masing. Minimal enam kalimat per agent supaya tidak cepat berulang. Hanya satu orang berbicara pada satu waktu, bergantian. Isi kalimat diserahkan ke pembangun, dengan acuan contoh pada prototipe.

## 5. Interaksi pengguna

**[Keputusan pemilik]** Opsi "menonton + sedikit kendali":

1. **Klik karakter** (termasuk customer saat ada): panel kecil berisi nama, jabatan, ruangan, aktivitas sekarang, dan kalimat terakhir yang diucapkan.
2. **Kontrol waktu**: jeda dan lanjut, lompat ke jam tertentu (minimal ke jam istirahat dan ke jam rapat), mulai ulang hari.
3. **Tombol "Terima pesanan"**: pilih satu dari tiga pesanan contoh. Selama satu pesanan berjalan, tombol dinonaktifkan. Tombol juga nonaktif saat istirahat, saat rapat harian, dan di luar 08:00 sampai 16:00, dengan keterangan alasannya. **[Keputusan saya]**
4. **Kamera**: putar dan zoom.

### Alur pesanan contoh
Alur dijalankan skrip. Ada kartu "Pesanan aktif" berisi daftar langkah dengan centang. **[Keputusan saya]** Jika istirahat atau rapat harian dimulai di tengah pesanan, pesanan ditunda (kartu menampilkan "Ditunda: istirahat" atau "Ditunda: rapat") dan lanjut setelahnya. Customer yang sedang menunggu duduk di sofa lobby.

Alur umum: customer masuk dan menuju meja PESANAN di lobby, CEO datang menyapa dan menerima pesanan, CEO membawa customer ke ruang rapat bersama agent terkait untuk membahas kebutuhan, agent bekerja di ruangnya, David memeriksa, semua berkumpul di ruang rapat, CEO menyerahkan hasil di lobby, customer merayakan lalu pulang.

| Pesanan | Agent yang terlibat (berurutan atau paralel) |
|---|---|
| Website sistem | Michael (kebutuhan) → Sarah (rancangan layar) → Alex dan Rina paralel → Raka (luncurkan) → David (uji) |
| Aplikasi Android (APK) | Michael → Sarah → Bima, Rina paralel → Raka (build) → David |
| Desain (logo dan poster) | Michael (riset referensi) → Sarah dan Laras paralel → David (periksa konsistensi) |

Maya hadir di rapat awal untuk "menugaskan" agent. **[Keputusan saya]**

## 6. Arsitektur versi 1

- **Tumpukan:** Vite + React untuk HUD dan panel, Three.js murni untuk adegan 3D. **[Keputusan saya]** Tanpa React Three Fiber agar lapisannya sedikit dan mudah dipelajari. Bahasa: TypeScript.
- **Mesin simulasi** (`SimEngine`): tidak boleh bergantung pada Three.js atau DOM. Isinya jam simulasi, jadwal, skrip pesanan, pencarian jalur, dan keadaan tiap agent. Keluarannya adalah event bertipe.
- **Tampilan** (`SceneController`): hanya membaca event dan menganimasikan.
- **Antarmuka sumber event** (`EventSource`): v1 memakai `LocalSimSource`. Fase 2 menambah `WebSocketSource` untuk Laravel Reverb tanpa mengubah tampilan.
- **Event minimal:** `clock_tick`, `agent_state_changed` (agent, keadaan, tujuan, teks aktivitas), `agent_said` (agent, kalimat), `order_started`, `order_step_changed`, `order_finished`. Rinciannya diserahkan ke pembangun, tetapi keadaan visual harus terpisah dari status tugas, sesuai dokumen awal.
- **Pencarian jalur:** A\* pada grid, dengan dinding dan perabot sebagai penghalang dan pintu sebagai celah.
- **Penerapan:** situs statis, bisa dibuka dari satu komputer atau diunggah ke hosting statis gratis. **[Keputusan saya]**
- **Bahasa tampilan:** semua teks di layar berbahasa Indonesia. **[Keputusan saya]**
- **Target:** peramban desktop terbaru, lancar dengan 11 karakter di laptop biasa.

## 7. Hubungan dengan dokumen rancangan awal

- Phaser.js diganti Three.js. Aseprite dan Tiled tidak dipakai.
- Developer dipecah menjadi Frontend, Backend, Mobile, dan DevOps. Desain dipecah menjadi UI/UX dan Graphic. HRD ditambahkan, sehingga agent menjadi 10.
- Fase 1 dokumen awal (kantor dan satu karakter) dilebur ke versi 1 ini. Sebelas karakter sekaligus tidak menjadi masalah karena semuanya skrip dan memakai badan dasar yang sama.
- Fase 2 sampai 5 (Laravel dan PostgreSQL, Claude API, real-time, fitur lanjut) tetap berlaku. Pengaktifan AI sungguhan dimulai dari CEO, lalu agent lain satu per satu. Penyedia model yang dipakai kini OrcaRouter gratis dengan cadangan OpenRouter, bukan Claude API langsung (lihat bagian 10).

## 8. Kriteria selesai versi 1

1. Kantor tampil 3D miring dengan seluruh ruangan, perabot, 10 agent, dan 1 customer yang bisa tampil.
2. Satu hari kantor berjalan penuh dari datang sampai pulang dan mengulang, dengan kegiatan sesuai tabel jam.
3. Saat istirahat semua agent berpindah ke ruang istirahat lewat pintu, tanpa menembus dinding atau perabot, dan ada obrolan dengan balon bicara.
4. Tiap peran punya aktivitas kerja yang berbeda dan terlihat.
5. Klik karakter membuka panel info yang benar.
6. Kontrol jeda, lompat jam, dan mulai ulang berfungsi.
7. Tiga pesanan contoh berjalan sampai selesai dengan kartu langkah yang ikut berubah.
8. Mesin simulasi bisa dijalankan dan diuji tanpa Three.js.
9. Berjalan lancar di laptop biasa pada Chrome atau Edge terbaru.

## 9. Diserahkan ke pembangun

Koordinat dan ukuran tepat tiap perabot, parameter animasi, isi kalimat obrolan, bentuk panel dan kartu, urutan waktu tiap langkah pesanan, dan nilai awal kamera. Acuan: artboard di kanvas dan prototipe 3D yang sudah disetujui.

## 10. Tahap AI (setelah versi 1 selesai)

Bagian ini **tidak dikerjakan sebelum kriteria versi 1 (bagian 8) terpenuhi**. Kriteria versi 1 tidak berubah. Bagian ini hanya menetapkan arah dan batasnya agar rancangan versi 1 tidak perlu dibongkar.

### 10.1 Tujuan
Agent berhenti memakai skrip dan mulai berpikir sungguhan lewat model bahasa: CEO membaca pesanan yang diketik pemilik dan memecahnya menjadi tugas, agent spesialis mengerjakan bagiannya, dan obrolan di kantor ditulis menurut keadaan saat itu. Tampilan 3D, jadwal, dan event tetap sama.

### 10.2 Penyedia dan anggaran
- **[Keputusan pemilik]** Tahap awal memakai OrcaRouter paket gratis (model berakhiran `-free`, atau `orcarouter/free`). Pemilik juga punya kredit OpenRouter sebesar $4 sebagai cadangan jika kualitas model gratis kurang.
- **[Keputusan saya]** Penyedia dipilih lewat `.env` backend: alamat dasar (format OpenAI), kunci, dan nama model untuk tiap peran. Berganti penyedia tidak boleh mengubah kode.
- Batas model gratis menurut sumber komunitas: sekitar 10 permintaan per menit tanpa top-up. Pembangun harus memeriksa batas sebenarnya di dashboard sebelum merancang antrean.
- Jika memakai model berbayar, **perkiraan saya** (belum diukur): CEO model menengah dan spesialis model murah menghabiskan sekitar $0,02 per pesanan, jadi $4 cukup untuk sekitar 180 pesanan. Angka ini bergantung pada asumsi sekitar 10 panggilan dan 28 ribu token per pesanan, dan harus diganti dengan hasil ukur.
- **[Keputusan saya]** Backend mencatat biaya dan memakai batas harian. Pada model berbayar, sistem berhenti otomatis di sekitar $3,5 dan HUD menampilkan meter biaya.

### 10.3 Yang dikerjakan AI
1. **Pesanan sungguhan.** Pemilik mengetik pesanan. CEO menghasilkan rencana tugas berformat JSON (siapa, mengerjakan apa, urutan). Backend memvalidasi rencana, lalu tiap agent mengerjakan tugasnya lewat satu panggilan dengan peran dan tugas yang jelas. Hasilnya **teks** yang disimpan: kebutuhan, rancangan layar, desain API, kode sebagai teks, skenario uji.
2. **Obrolan.** Kalimat ditulis model menurut kepribadian peran, jam, dan kejadian terakhir. Prioritas lebih rendah dari pesanan.
3. **Ingatan kecil.** Tiap agent hanya membawa beberapa kejadian terakhir agar biaya tetap kecil.

### 10.4 Pemetaan ke tampilan
Tampilan tidak mengenal AI, hanya event. **[Keputusan saya]**
- Panggilan sedang menunggu: `agent_state_changed` ke keadaan "berpikir".
- Jawaban mengalir: keadaan "mengetik".
- Hasil selesai: `agent_said` berisi ringkasan serah terima, lalu agent berjalan ke agent berikutnya.
- Event baru yang dibutuhkan: satu untuk hasil siap (agent, ringkasan, rujukan hasil) dan satu untuk meter biaya. Rincian diserahkan ke pembangun.
- Sumber event berganti dari `LocalSimSource` ke `WebSocketSource` tanpa mengubah `SceneController`.

### 10.5 Keamanan dan batas
- Kunci API hanya ada di `.env` backend. Tidak boleh ada di browser, repositori, atau tangkapan layar. `.env` masuk `.gitignore`.
- Rencana JSON dari CEO divalidasi: hanya nama agent yang dikenal, jumlah langkah dibatasi, dan urutan tidak boleh berputar.
- Output agent hanya teks dan tidak pernah dijalankan otomatis. Teks pesanan dari pengguna dibatasi panjangnya dan dianggap data, bukan perintah.
- Semua panggilan melewati satu antrean: pesanan lebih dulu dari obrolan, jumlah percobaan ulang dibatasi, ada batas waktu tunggu, dan ada model cadangan.
- Model gratis tidak dipakai untuk data pribadi atau rahasia. Kebijakan data tiap model belum diperiksa.

### 10.6 Batas yang jujur
Lewat API, agent hanya menghasilkan teks. APK atau situs yang benar-benar jadi butuh lingkungan eksekusi terpisah (membangun dan menjalankan kode dengan aman). Itu pekerjaan sendiri di luar dokumen ini. Selama belum ada, adegan seperti "Raka meluncurkan" tetap berupa simulasi.

### 10.7 Urutan dan kriteria selesai
1. Backend tipis (Laravel): penyimpan kunci, antrean, pencatat biaya, kirim event ke tampilan.
2. CEO AI: satu pesanan ketikan menghasilkan rencana yang valid dan karakter bergerak sesuai rencana itu.
3. Agent spesialis satu per satu, tiap agent menghasilkan teks hasil yang bisa dibuka dari panel.
4. Obrolan AI.

Selesai jika: pesanan ketikan berjalan dari lobby sampai serah terima tanpa skrip pesanan, antrean tidak melewati batas permintaan, biaya tercatat, dan tidak ada kunci di sisi browser.

### 10.8 Diserahkan ke pembangun
Isi prompt tiap peran, pilihan model per peran, skema JSON rencana, bentuk antrean dan percobaan ulang, serta cara kerja batas kredit per kunci di OpenRouter (cara mengaturnya belum dipastikan).

### 10.9 Keputusan saat memulai Tahap AI (2026-12-10)
- **[Keputusan pemilik]** Interaksi lewat **jendela chat**. Pemilik menulis permintaan, misalnya "buat website landing page tema pendidikan" atau "buat desain poster tema pendidikan". Hasilnya dikirim kembali lewat chat itu, sementara prosesnya terlihat di kantor: siapa sedang mengerjakan apa. Chat menggantikan tombol "Terima pesanan" di mode AI.
- **[Keputusan pemilik]** CEO tetap duduk membaca map saat bekerja, tidak berkeliling.
- **[Keputusan saya]** Backend memakai **Node + TypeScript**, bukan Laravel. Alasannya, PHP di komputer pemilik belum punya ekstensi wajib Laravel (openssl, mbstring, curl, sqlite) dan mengaktifkannya berarti mengubah pengaturan sistem. Node sudah terpasang, dan backend bisa memakai ulang `SimEngine` dan tipe event. Data disimpan sebagai file JSON dan teks, tanpa database.
- **[Keputusan saya]** Simulasi berjalan di backend. Browser menerimanya lewat `WebSocketSource`. Mode lokal v1 (tanpa server) tetap ada.
- **[Keputusan saya]** Alurnya: rencana dulu. CEO menyusun rencana di mejanya (keadaan "berpikir"). Setelah rencana sah, customer datang dan alur pesanan v1 berjalan. Tiap langkah kerja baru selesai setelah hasil AI agent itu masuk.
- **[Keputusan saya, mengubah 10.6]** Hasil berupa halaman web (satu file HTML) atau poster (SVG) bisa **dipratinjau** di chat. Pratinjau memakai bingkai `sandbox` tanpa izin skrip dan kebijakan konten `default-src 'none'`, jadi tidak ada kode yang dijalankan. Model bahasa hanya menghasilkan teks, sehingga poster dibuat sebagai SVG, bukan gambar foto.
