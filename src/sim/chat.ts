import type { AgentId } from './types';

type StaffId = Exclude<AgentId, 'customer'>;

/** Teks aktivitas kerja tiap peran (spec 4.5). */
export const WORK_TEXT: Record<StaffId, string> = {
  ceo: 'Membaca map dan berkeliling',
  maya: 'Mencatat di papan jepit',
  alex: 'Mengetik kode tampilan',
  rina: 'Mengetik lalu memeriksa log',
  bima: 'Menguji aplikasi di ponsel',
  raka: 'Menyiapkan peluncuran',
  sarah: 'Menggambar di tablet',
  laras: 'Melukis dan menata warna',
  michael: 'Membaca dan mencatat',
  david: 'Memeriksa layar dengan kaca pembesar',
};

/** Kalimat obrolan santai tiap agent (spec 4.6). */
export const CHAT_LINES: Record<StaffId, string[]> = {
  ceo: [
    'Kalau customer senang, kita semua senang.',
    'Rapatnya singkat saja, janji. Lima menit. Mungkin tujuh.',
    'Saya cuma CEO, yang kerja keras tetap kalian.',
    'Target bulan ini: nol bug, banyak kopi.',
    'Pesanan baru? Ayo, siapa yang paling semangat?',
    'Map saya penuh rencana. Sebagian rencana makan siang.',
  ],
  maya: [
    'Jangan lupa minum air putih, bukan cuma kopi!',
    'Absen pagi lengkap. Hebat, tim!',
    'Ada yang ulang tahun minggu ini? Kue saya yang urus.',
    'Papan jepit ini tahu semua rahasia kantor.',
    'Lembur boleh, tapi tidur juga penting.',
    'Saya catat: Alex sudah tiga kali bilang "sebentar lagi".',
  ],
  alex: [
    'Bug-nya ketemu: ternyata titik koma!',
    'Kopi dulu, baru lanjut.',
    'Tombolnya geser satu piksel, saya tidak bisa tidur.',
    'Di laptop saya jalan kok.',
    'Kenapa CSS selalu punya pendapat sendiri?',
    'Headset ini bukan buat musik, buat fokus. Kadang musik.',
  ],
  rina: [
    'API-nya jalan. Tinggal dites.',
    'Backend itu dapur: berantakan, tapi enak.',
    'Lognya panjang sekali, kayak antrean kantin.',
    'Database-nya sehat, saya yang kurang tidur.',
    'Jangan sentuh server kecil saya, ya.',
    'Error 500 itu cara server bilang dia lelah.',
  ],
  bima: [
    'Aplikasinya jalan di tiga ponsel!',
    'Siapa mau coba APK-nya?',
    'Ponsel keempat saya mulai panas, kayak gorengan.',
    'Rambut jabrik ini bantu sinyal, katanya.',
    'Tombol kembali Android itu misteri abadi.',
    'Build-nya hijau! Saya mau foto dulu.',
  ],
  raka: [
    'Deploy jam tiga, ya.',
    'Jangan push langsung ke main!',
    'Servernya aman, kunci inggris saya siap.',
    'Kalau semua lancar, berarti saya kerja diam-diam.',
    'Kupluk ini pelindung dari server yang terlalu dingin.',
    'Peluncuran itu seni: tegang, lalu lega.',
  ],
  sarah: [
    'Warna tombolnya biru atau biru sedikit lebih biru?',
    'Pengguna tidak membaca, mereka memindai.',
    'Beret ini sumber ide saya. Serius.',
    'Layar login sudah cantik, tinggal ramah.',
    'Kalau bingung pakai aplikasinya, berarti saya belum selesai.',
    'Tablet saya penuh coretan, semua penting.',
  ],
  laras: [
    'Logo ini sudah versi kedua belas. Yang final.',
    'Kuning bukan sekadar kuning, ini kuning pagi.',
    'Cipratan cat di baju ini disengaja. Hampir.',
    'Poster tanpa ruang kosong itu sesak napas.',
    'Font ini terlalu serius, ayo kita ajak bercanda.',
    'Kuas saya lebih rapi daripada meja saya.',
  ],
  michael: [
    'Menurut data, kopi menaikkan semangat dua puluh persen.',
    'Saya baca tiga artikel, semuanya beda pendapat.',
    'Buku catatan ini sudah halaman terakhir lagi.',
    'Kebutuhan customer harus jelas sebelum kita mulai.',
    'Kacamata ini bukan gaya, ini kebutuhan riset.',
    'Saya punya grafik untuk itu. Tunggu sebentar.',
  ],
  david: [
    'Saya ketemu bug. Maaf, dua.',
    'Centang hijau! Yang ini lulus.',
    'Kaca pembesar ini tidak pernah bohong.',
    'Sudah dites di mode gelap belum?',
    'Kalau saya diam, berarti semua aman.',
    'Klik sepuluh kali cepat-cepat. Nah, rusak kan.',
  ],
};
