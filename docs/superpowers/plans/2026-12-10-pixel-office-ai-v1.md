# Pixel Office AI v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Jika skill itu tidak terpasang, kerjakan task berurutan sendiri: tes dulu, implementasi, jalankan tes, commit.

**Goal:** Kantor 3D bergaya voxel berisi 10 agent dan 1 customer yang hidup menurut jadwal hari kantor yang dipercepat, dengan kontrol waktu dan kamera, klik karakter, dan tiga pesanan contoh.

**Architecture:** `SimEngine` (TypeScript murni, tanpa Three.js dan DOM) menjalankan jam, jadwal, pencarian jalur A\*, dan skrip pesanan, lalu mengeluarkan `SimEvent` bertipe. `LocalSimSource` membungkusnya sebagai `EventSource`. `SceneController` (Three.js) dan UI React hanya membaca event.

**Tech Stack:** Vite, React, TypeScript strict, three (tanpa React Three Fiber), vitest, @testing-library/react, jsdom, playwright (hanya untuk uji asap).

**Spec:** `docs/superpowers/specs/2026-12-09-pixel-office-ai-v1-design.md`. Kerjakan bagian 1 sampai 9. **Bagian 10 (Tahap AI) tidak dikerjakan di rencana ini.** Referensi visual: `docs/design-ref/` (`Denah.dc.html`, `Karakter.dc.html`, `spike3d.html`, yaitu prototipe 3D yang sudah disetujui).

## Global Constraints

- Vite + React + TypeScript + Three.js murni. Tanpa React Three Fiber, Phaser, Aseprite, atau Tiled.
- `src/sim/` tidak boleh mengimpor `three`, `react`, atau memakai DOM. Uji sim berjalan di lingkungan vitest `node`.
- Tanpa AI, backend, database, login, atau multi-pengguna. Tanpa aset eksternal: semua model dari kode.
- Semua teks di layar berbahasa Indonesia.
- Lama satu hari kantor: satu konstanta `DAY_REAL_SECONDS = 600` (08:00 sampai 17:00).
- Render beresolusi 1/3 lalu diperbesar dengan `image-rendering: pixelated`, ada pilihan untuk mematikannya.
- Event minimal: `clock_tick`, `agent_state_changed`, `agent_said`, `order_started`, `order_step_changed`, `order_finished`. Keadaan visual (`Activity`) terpisah dari status pesanan.
- Penerapan: situs statis (`vite build`, `base: './'`). Target Chrome atau Edge terbaru, lancar dengan 11 karakter di laptop biasa.

## Review Focus

1. Pesanan diterima tepat di batas jam (15:59 boleh, 16:00 tidak) dan di tengah istirahat atau rapat: tombol nonaktif dengan alasan, pesanan yang sedang jalan ditunda lalu lanjut. (Task 5)
2. "Terima pesanan" ditekan dua kali beruntun atau saat pesanan aktif: hanya satu pesanan berjalan. (Task 5, 10)
3. Lompat jam ke sembarang menit (awal, tengah istirahat, tengah rapat, setelah 17:00): tiap agent berada di tempat yang sesuai fase, tidak di sel terblokir, tidak ada yang hilang. (Task 4)
4. Mulai ulang atau lompat jam saat pesanan berjalan: pesanan dibatalkan, customer hilang, kartu pesanan hilang. (Task 5)
5. Tab dibiarkan di latar lalu dibuka lagi (selisih waktu antar frame sangat besar): jam dan posisi tidak meloncat. (Task 4)

---

### Task 1: Scaffold, tipe bersama, jam, dan jadwal

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.gitignore`, `src/main.tsx` (hanya `<div id="root">` kosong), `src/sim/types.ts`, `src/sim/constants.ts`, `src/sim/schedule.ts`, `src/sim/clock.ts`
- Test: `src/sim/schedule.test.ts`, `src/sim/clock.test.ts`

**Interfaces:**
- Produces `src/sim/types.ts` (dipakai semua task; salin persis):
```ts
export type AgentId = 'ceo'|'maya'|'alex'|'rina'|'bima'|'raka'|'sarah'|'laras'|'michael'|'david'|'customer';
export type RoomId = 'tech'|'design'|'research'|'management'|'meeting'|'lounge'|'lobby';
export type Phase = 'arrival'|'work'|'break'|'meeting'|'departure';
export type Activity = 'absent'|'walking'|'working'|'thinking'|'discussing'|'chatting'|'meeting'|'waiting'|'celebrating';
export type OrderId = 'website'|'apk'|'design';
export interface Vec2 { x: number; z: number }            // satuan sel grid, sel (i,j) berpusat di (i+0.5, j+0.5)
export type SimEvent =
  | { type: 'clock_tick'; minute: number; phase: Phase }  // hanya saat menit bulat berganti
  | { type: 'agent_state_changed'; agent: AgentId; activity: Activity; room: RoomId | null; text: string; path: Vec2[]; snap: boolean }
  | { type: 'agent_said'; agent: AgentId; line: string }
  | { type: 'order_started'; order: OrderId; title: string; steps: string[] }
  | { type: 'order_step_changed'; order: OrderId; stepIndex: number; paused: 'istirahat' | 'rapat' | null }
  | { type: 'order_finished'; order: OrderId; cancelled: boolean };
export type AcceptCheck = { ok: true } | { ok: false; reason: string };  // reason berbahasa Indonesia
export interface EventSource {
  subscribe(fn: (e: SimEvent) => void): () => void;
  start(): void; stop(): void;
  setPaused(p: boolean): void; readonly paused: boolean;
  jumpTo(minute: number): void; restart(): void;
  acceptOrder(id: OrderId): void; canAcceptOrder(): AcceptCheck;
}
```
Arti `path`: sel yang harus dilalui dari posisi sekarang. Jika `snap` true, agent langsung ditaruh di elemen terakhir `path`. `activity: 'absent'` menyembunyikan agent (`room: null`).
- Produces `constants.ts`: `DAY_REAL_SECONDS=600`, `DAY_START=480`, `DAY_END=1020`, `DEPARTURE_END=1050` (menit sejak 00:00), `MINUTES_PER_SECOND=(DAY_END-DAY_START)/DAY_REAL_SECONDS`, `WALK_CELLS_PER_SECOND=3`.
- Produces `schedule.ts`: `phaseAt(minute: number): Phase`, `formatTime(minute: number): string` (`'HH:MM'`).
- Produces `clock.ts`: `class SimClock { minute: number; paused: boolean; advance(dtSeconds: number): { dayWrapped: boolean }; jumpTo(minute: number): void; restart(): void }`. Mulai di 480. Lewat 1050 kembali ke 480 (`dayWrapped: true`).

- [ ] **Step 1: Scaffold.** `git init`, lalu proyek Vite React TypeScript strict di akar repo dengan devDependencies vitest, jsdom, @testing-library/react, @testing-library/user-event, playwright. Skrip: `dev`, `build`, `preview`, `test` (`vitest run`), `typecheck` (`tsc --noEmit`), `smoke`. `vite.config.ts`: `base: './'`. Tulis `types.ts` dan `constants.ts` persis di atas.
- [ ] **Step 2: Tulis tes yang gagal.**
```ts
// schedule.test.ts
expect(phaseAt(480)).toBe('arrival'); expect(phaseAt(539)).toBe('arrival');
expect(phaseAt(540)).toBe('work');    expect(phaseAt(719)).toBe('work');
expect(phaseAt(720)).toBe('break');   expect(phaseAt(779)).toBe('break');
expect(phaseAt(780)).toBe('work');    expect(phaseAt(899)).toBe('work');
expect(phaseAt(900)).toBe('meeting'); expect(phaseAt(929)).toBe('meeting');
expect(phaseAt(930)).toBe('work');    expect(phaseAt(1019)).toBe('work');
expect(phaseAt(1020)).toBe('departure'); expect(phaseAt(1049)).toBe('departure');
expect(formatTime(485)).toBe('08:05');
// clock.test.ts
// advance(600) dari awal -> minute ≈ 1020 (toBeCloseTo); advance melewati 1050 -> minute kembali ≥ 480 dan dayWrapped true;
// paused=true -> advance tidak mengubah minute; jumpTo(2000) -> minute di dalam [480, 1020); jumpTo(0) -> 480.
```
- [ ] **Step 3: Jalankan:** `npx vitest run src/sim` → FAIL (modul belum ada).
- [ ] **Step 4: Implementasikan** `schedule.ts` dan `clock.ts` sesuai Interfaces.
- [ ] **Step 5: Jalankan** `npx vitest run src/sim && npm run typecheck` → PASS.
- [ ] **Step 6: Commit** `chore: scaffold, tipe bersama, jam, dan jadwal`.

### Task 2: Denah grid dan pencarian jalur

**Files:**
- Create: `src/sim/map.ts`, `src/sim/path.ts`
- Test: `src/sim/map.test.ts`, `src/sim/path.test.ts`

**Interfaces:**
- Consumes: `AgentId`, `RoomId`, `Vec2`.
- Produces:
```ts
export interface Furniture { kind: string; room: RoomId; x: number; z: number; w: number; d: number }
export interface OfficeMap {
  width: number; depth: number; blocked: boolean[][];               // blocked[z][x]
  rooms: Record<RoomId, { x0: number; z0: number; x1: number; z1: number }>;
  doors: Vec2[]; entrance: Vec2;                                    // entrance = pintu masuk lobby
  desk: Record<Exclude<AgentId, 'customer'>, Vec2>;                 // titik duduk tiap agent
  meetingSeats: Vec2[];                                             // 8
  loungeSpots: Vec2[];                                              // ≥ 10 titik berdiri/duduk di ruang istirahat
  pesananDesk: Vec2; lobbySofa: Vec2; handoverSpot: Vec2;
  furniture: Furniture[];
}
export const OFFICE: OfficeMap;
export const ROOM_LABELS: Record<RoomId, string>; // 'Ruang Teknologi','Studio Desain','Riset dan Mutu','Ruang Manajemen','Ruang Rapat','Ruang Istirahat','Lobby'
export function roomAt(map: OfficeMap, p: Vec2): RoomId | null;
export function findPath(map: OfficeMap, from: Vec2, to: Vec2): Vec2[]; // A* 4 arah pada sel tidak terblokir; [] jika tak terjangkau
```

- [ ] **Step 1: Tes yang gagal.**
  - Dari `entrance`, `findPath` ke setiap `desk`, `meetingSeats`, `loungeSpots`, `pesananDesk`, `lobbySofa`, `handoverSpot` tidak kosong dan tak ada sel path yang `blocked`.
  - `findPath` ke sel terblokir mengembalikan `[]`.
  - Path dari `desk.alex` ke `desk.sarah` melewati minimal satu sel pintu (`doors`).
  - Jumlah meja di `furniture` (`kind === 'desk'`): tech 4, design 2, research 2, management 2; `meetingSeats.length === 8`.
  - `roomAt(OFFICE, OFFICE.desk.rina) === 'tech'` dan `roomAt(OFFICE, OFFICE.desk.david) === 'research'`.
- [ ] **Step 2:** `npx vitest run src/sim/map.test.ts src/sim/path.test.ts` → FAIL.
- [ ] **Step 3: Implementasikan** `OFFICE` mengikuti `docs/design-ref/Denah.dc.html` (7 ruang sesuai tabel spec 4.1, pintu sebagai celah dinding, perabot menjadi sel terblokir) dan `findPath`.
- [ ] **Step 4:** tes yang sama → PASS.
- [ ] **Step 5: Commit** `feat(sim): denah grid dan pencarian jalur A*`.

### Task 3: Roster dan kalimat obrolan

**Files:**
- Create: `src/sim/roster.ts`, `src/sim/chat.ts`
- Test: `src/sim/roster.test.ts`

**Interfaces:**
- Consumes: `AgentId`, `RoomId`.
- Produces:
```ts
export interface AgentDef { id: AgentId; name: string; title: string; room: RoomId; shirt: number; prop: string }
export const ROSTER: AgentDef[];  // 11 entri, urutan spec 4.2
export const CHAT_LINES: Record<Exclude<AgentId, 'customer'>, string[]>;
export const WORK_TEXT: Record<Exclude<AgentId, 'customer'>, string>; // teks aktivitas kerja per peran
```

- [ ] **Step 1: Tes yang gagal.**
  - `ROSTER.map(a => a.name)` sama persis dengan `['CEO','Maya','Alex','Rina','Bima','Raka','Sarah','Laras','Michael','David','Customer']`.
  - `title` Maya `'HRD'`, Alex `'Frontend'`, Rina `'Backend'`, Bima `'Mobile (APK)'`, Raka `'DevOps'`, Sarah `'UI/UX Designer'`, Laras `'Graphic Designer'`, Michael `'Researcher dan analis'`, David `'QA Tester'`.
  - 11 nilai `shirt` unik.
  - Tiap agent punya ≥ 6 `CHAT_LINES` unik tak kosong.
  - 10 `WORK_TEXT` unik (kriteria 4: aktivitas kerja tiap peran berbeda); isinya mengikuti spec 4.5 (mis. Alex "Mengetik kode tampilan", David "Memeriksa layar").
- [ ] **Step 2:** `npx vitest run src/sim/roster.test.ts` → FAIL.
- [ ] **Step 3: Isi data.** Warna baju mengikuti nama warna spec 4.2 dan `docs/design-ref/Karakter.dc.html`. `room` agent = ruang mejanya. Kalimat obrolan berbahasa Indonesia, santai, dan bercanda tentang pekerjaan peran itu.
- [ ] **Step 4:** tes → PASS.
- [ ] **Step 5: Commit** `feat(sim): roster 11 karakter dan kalimat obrolan`.

### Task 4: SimEngine, hari kantor

**Files:**
- Create: `src/sim/engine.ts`
- Test: `src/sim/engine.test.ts` (pakai `mulberry32(seed)` kecil di berkas tes sebagai `rng`)

**Interfaces:**
- Consumes: semua modul `src/sim/*` dari Task 1 sampai 3.
- Produces:
```ts
export const MAX_DT = 0.25;            // detik; advance() memotong dt sebesar ini
export const SPEECH_GAP_SECONDS = 3;   // jarak minimal antar agent_said
export class SimEngine {
  constructor(opts?: { rng?: () => number });
  readonly clock: SimClock;
  advance(dtSeconds: number): SimEvent[];
  jumpTo(minute: number): SimEvent[];    // menaruh agent sesuai fase dengan snap:true
  restart(): SimEvent[];
  setPaused(p: boolean): void;
  positionOf(id: AgentId): Vec2 | null;  // null = tidak ada di kantor
}
```
Perilaku (spec 4.4 dan 4.5): kedatangan bertahap (agent ke-i datang di menit 480 + 5i) lewat `entrance` ke `desk`; kerja (`activity: 'working'`, `text: WORK_TEXT[id]`) diselingi `thinking` acak dan sesekali `discussing` dua agent (berdiri berhadapan di meja salah satunya); istirahat: semua ke `loungeSpots`, `chatting`, bergantian bicara satu per satu; rapat 15:00 di `meetingSeats`; pukul 17:00 semua berjalan ke `entrance` lalu `activity: 'absent'`. Maya berkeliling dan mengucap kalimat berisi kata "istirahat" antara 11:50 dan 12:00 serta menyambut pagi di lobby. Posisi dihitung engine (berjalan `WALK_CELLS_PER_SECOND` sel/detik menyusuri `path`).

- [ ] **Step 1: Tes yang gagal** (seed tetap, engine di-`advance` dengan langkah 0.1 detik).
  - 08:30: 10 agent punya `positionOf` bukan null, customer null.
  - Antara 11:50 dan 12:00: ada `agent_said` dari `maya` yang `line` memuat `'istirahat'`.
  - 12:20: `roomAt(OFFICE, positionOf(id)) === 'lounge'` untuk 10 agent. 15:10: semuanya `'meeting'`.
  - Setelah 1049: semua `positionOf` null. Setelah wrap, `clock_tick` dengan `minute: 480` muncul.
  - Satu hari penuh: tidak ada posisi (floor x, floor z) yang `blocked` pada setiap langkah.
  - Selisih waktu antar `agent_said` berurutan ≥ `SPEECH_GAP_SECONDS`.
  - Pukul 10:00: `text` aktivitas kerja terakhir 10 agent semuanya berbeda.
  - Antara 09:00 dan 12:00 muncul minimal satu pasangan `discussing`.
  - Dua engine ber-seed sama menghasilkan urutan event identik (`JSON.stringify`) selama 5 menit simulasi.
  - **Lompat jam:** untuk m dalam `[480, 545, 720, 725, 779, 900, 915, 1019, 1030]`, setelah `jumpTo(m)` tiap agent: fase `work`/`arrival` → di ruang mejanya, `break` → `lounge`, `meeting` → `meeting`, `departure` → `null`; tak ada yang di sel terblokir.
  - **dt besar:** `advance(60)` menaikkan `clock.minute` paling banyak `MAX_DT * MINUTES_PER_SECOND`.
  - `clock_tick` hanya keluar saat menit bulat berganti (maju 1 menit simulasi → tepat 1 tick).
- [ ] **Step 2:** `npx vitest run src/sim/engine.test.ts` → FAIL.
- [ ] **Step 3: Implementasikan** `SimEngine`. Pakai mesin keadaan per agent (`absent | walking | working | …`) dan satu antrean bicara global.
- [ ] **Step 4:** tes → PASS. Kriteria 8: seluruh tes `src/sim` berjalan di lingkungan `node`.
- [ ] **Step 5: Commit** `feat(sim): SimEngine hari kantor`.

### Task 5: Pesanan

**Files:**
- Create: `src/sim/orders.ts`
- Modify: `src/sim/engine.ts` (tambah metode pesanan)
- Test: `src/sim/orders.test.ts`

**Interfaces:**
- Consumes: `SimEngine`, `OrderId`, `AgentId`, `AcceptCheck`, `OFFICE` (`pesananDesk`, `lobbySofa`, `handoverSpot`).
- Produces:
```ts
export interface OrderStep { label: string; agents: AgentId[] }
export const ORDERS: Record<OrderId, { title: string; steps: OrderStep[] }>;
// SimEngine tambahan:
acceptOrder(id: OrderId): SimEvent[];   // [] jika tidak boleh
canAcceptOrder(): AcceptCheck;          // reason: 'Sedang istirahat' | 'Sedang rapat harian' | 'Di luar jam 08:00 sampai 16:00' | 'Pesanan lain sedang berjalan'
```
Alur tiap pesanan (spec 5): customer masuk dan ke `pesananDesk`, CEO menyapa dan menerima; CEO membawa customer ke ruang rapat bersama agent terkait dan **Maya** (menugaskan); langkah kerja berurutan sesuai tabel (agent dalam satu langkah bekerja paralel di ruangnya); David memeriksa; semua berkumpul di ruang rapat; CEO menyerahkan hasil di `handoverSpot`; customer `celebrating` lalu pulang lewat `entrance`. Selama menunggu customer `waiting` di `lobbySofa`. Judul: `'Website sistem'`, `'Aplikasi Android (APK)'`, `'Desain (logo dan poster)'`. Durasi langkah kerja adalah konstanta yang disetel hingga tes "selesai sebelum 17:00" lulus.

- [ ] **Step 1: Tes yang gagal.**
  - Urutan langkah kerja `agents`: website `[michael] → [sarah] → [alex,rina] → [raka] → [david]`; apk `[michael] → [sarah] → [bima,rina] → [raka] → [david]`; design `[michael] → [sarah,laras] → [david]`. `steps[0].agents` memuat `customer` dan `ceo`; `steps[1].agents` memuat `maya`; langkah terakhir memuat `customer`.
  - `canAcceptOrder()`: `jumpTo(959)` → `{ok:true}`; `jumpTo(960)` → `{ok:false, reason:'Di luar jam 08:00 sampai 16:00'}`; di 720 → `'Sedang istirahat'`; di 900 → `'Sedang rapat harian'`; saat pesanan aktif → `'Pesanan lain sedang berjalan'`.
  - Dari menit 540, tiap `OrderId`: event berurutan `order_started` → `order_step_changed` dengan `stepIndex` 0..n-1 naik satu-satu → `order_finished{cancelled:false}`. `order_started.steps` = label semua langkah.
  - **Batas:** dimulai di menit 959 (`jumpTo(959)` lalu `acceptOrder`), tiap `OrderId` selesai sebelum `clock.minute` 1020.
  - **Tunda:** mulai di 710; antara 720 dan 780 `order_step_changed` bertanda `paused:'istirahat'` dan `stepIndex` tidak naik; setelah 780 `paused:null` dan lanjut. Hal sama untuk rapat (`'rapat'`).
  - **Dobel:** `acceptOrder('apk')` kedua saat pesanan aktif mengembalikan `[]` dan tidak mengeluarkan `order_started` lagi.
  - **Batal:** `restart()` atau `jumpTo(...)` saat pesanan aktif mengeluarkan `order_finished{cancelled:true}` dan `positionOf('customer') === null`.
- [ ] **Step 2:** `npx vitest run src/sim/orders.test.ts` → FAIL.
- [ ] **Step 3: Implementasikan** `ORDERS` (data) dan logika pesanan di engine sebagai mesin keadaan terpisah dari `Activity` agent.
- [ ] **Step 4:** `npx vitest run src/sim` → PASS.
- [ ] **Step 5: Commit** `feat(sim): tiga pesanan contoh dengan tunda dan batal`.

### Task 6: LocalSimSource

**Files:**
- Create: `src/sim/LocalSimSource.ts`
- Test: `src/sim/LocalSimSource.test.ts`

**Interfaces:**
- Consumes: `SimEngine`, `EventSource`.
- Produces:
```ts
export interface Scheduler { request(cb: (nowMs: number) => void): number; cancel(id: number): void }
export class LocalSimSource implements EventSource {
  constructor(engine?: SimEngine, scheduler?: Scheduler);   // default scheduler = requestAnimationFrame
}
```
Tiap frame memanggil `engine.advance(dt)` (dt dalam detik dari selisih `nowMs`) dan meneruskan event ke pelanggan.

- [ ] **Step 1: Tes yang gagal** dengan `Scheduler` palsu: pelanggan menerima event setelah `start()`; `unsubscribe` menghentikan pengiriman; `setPaused(true)` membuat `clock.minute` tidak berubah; `jumpTo`, `restart`, `acceptOrder` meneruskan event engine ke pelanggan; `stop()` membatalkan frame berikutnya.
- [ ] **Step 2:** `npx vitest run src/sim/LocalSimSource.test.ts` → FAIL.
- [ ] **Step 3: Implementasikan.**
- [ ] **Step 4:** tes → PASS.
- [ ] **Step 5: Commit** `feat(sim): LocalSimSource sebagai EventSource`.

### Task 7: Adegan 3D dasar (kamera, pixel, kantor)

**Files:**
- Create: `src/scene/cameraMath.ts`, `src/scene/office3d.ts`, `src/scene/SceneController.ts`
- Test: `src/scene/cameraMath.test.ts`, `src/scene/office3d.test.ts`

**Interfaces:**
- Consumes: `OFFICE`, `OfficeMap`, `Furniture`.
- Produces:
```ts
export interface CameraState { azimuthDeg: number; elevationDeg: number; zoom: number }
export const CAMERA_DEFAULT: CameraState;  // { azimuthDeg: 56, elevationDeg: 34, zoom: 1.2 } (nilai prototipe)
export const AZIMUTH_RANGE: [number, number];    // awal [21, 91] (56 ± 35); sesuaikan di prototipe agar sisi terbuka selalu menghadap kamera
export const ELEVATION_RANGE: [number, number];  // [15, 60]
export const ZOOM_RANGE: [number, number];       // [0.6, 3]
export function clampCamera(c: CameraState): CameraState;
export function buildOffice(map: OfficeMap): THREE.Group;   // lantai, dinding, perabot dari kotak; tiap objek: userData.kind, userData.room
export class SceneController {
  constructor(canvas: HTMLCanvasElement, map?: OfficeMap);
  setPixelated(on: boolean): void;   // render 1/3 resolusi + CSS image-rendering: pixelated
  resetCamera(): void;
  frame(dtSeconds: number): void;
  dispose(): void;
}
```
Orbit: seret = putar, roda = zoom, memakai `clampCamera`. Kamera ortografis; rumus posisi mengikuti `updateCamera()` di `docs/design-ref/spike3d.html`.

- [ ] **Step 1: Tes yang gagal.**
  - `clampCamera({azimuthDeg: 300, elevationDeg: 34, zoom: 1.2}).azimuthDeg === AZIMUTH_RANGE[1]`; `-50` → `AZIMUTH_RANGE[0]`; `zoom: 99` → 3; `zoom: 0.01` → 0.6; elevasi 5 → 15 dan 89 → 60; `CAMERA_DEFAULT` tidak berubah oleh `clampCamera`.
  - `buildOffice(OFFICE)` (berjalan di node, tanpa WebGL): jumlah objek ber-`userData.kind` sama dengan `OFFICE.furniture.length` untuk tiap `kind`; setiap objek `kind === 'wall'` punya `userData.side` bernilai `'back'` atau `'left'`.
- [ ] **Step 2:** `npx vitest run src/scene` → FAIL.
- [ ] **Step 3: Implementasikan.** Pencahayaan, bahan Lambert, dan garis tepi gelap mengikuti prototipe. Tambah `src/main.tsx` sementara yang memasang `SceneController` ke satu `<canvas>` dan memanggil `frame` tiap `requestAnimationFrame`.
- [ ] **Step 4:** tes → PASS. Cek manual: `npm run dev`, kantor tampak 3D miring dengan 7 ruangan dan perabot, bisa diputar dalam batas, di-zoom, dan bisa beralih pixel.
- [ ] **Step 5: Commit** `feat(scene): kamera ortografis, render pixel, dan model kantor`.

### Task 8: Karakter

**Files:**
- Create: `src/scene/character.ts`, `src/scene/pose.ts`
- Test: `src/scene/character.test.ts`, `src/scene/pose.test.ts`

**Interfaces:**
- Consumes: `AgentDef`, `ROSTER`, `Activity`, `AgentId`.
- Produces:
```ts
export function buildCharacter(def: AgentDef): THREE.Group;
// anak bernama: 'head','body','armL','armR','legL','legR', dan 'prop' (benda khas peran); garis tepi gelap
export interface Pose { armL: number; armR: number; legL: number; legR: number; headTilt: number; bob: number } // radian / satuan sel
export function poseFor(activity: Activity, agent: AgentId, t: number): Pose; // t = detik animasi
```
Dasar bentuk: `makeChar` di `docs/design-ref/spike3d.html`. Benda khas dan warna per peran mengikuti spec 4.2 dan `docs/design-ref/Karakter.dc.html`.

- [ ] **Step 1: Tes yang gagal.**
  - Untuk tiap `ROSTER`: `buildCharacter(def)` punya anak `head`, `body`, `armL`, `armR`, `legL`, `legR`, `prop`; lebar kotak `head` ≥ lebar kotak `body` (kepala besar); warna bahan `body` sama dengan `def.shirt`.
  - `poseFor('walking', 'alex', 0.25).legL` ≠ `poseFor('walking', 'alex', 0.25).legR`.
  - `poseFor('thinking', 'alex', 0.5).armR ≥ 2` (tangan ke kepala); `poseFor('celebrating', 'alex', 0.5)` mengangkat kedua lengan (`armL ≥ 2` dan `armR ≥ 2`).
  - Untuk `activity 'working'`, deret `poseFor(...)` selama t = 0..2 detik (langkah 0.1) berbeda antar peran: minimal 9 dari 10 agent tidak punya deret identik.
- [ ] **Step 2:** `npx vitest run src/scene/character.test.ts src/scene/pose.test.ts` → FAIL.
- [ ] **Step 3: Implementasikan.** Pose kerja per peran (mengetik, menggambar, membaca, memeriksa dengan kaca pembesar, dan seterusnya) mengikuti spec 4.5.
- [ ] **Step 4:** tes → PASS.
- [ ] **Step 5: Commit** `feat(scene): karakter dari kotak dan pose per aktivitas`.

### Task 9: Gerak, balon bicara, dan klik karakter

**Files:**
- Create: `src/scene/motion.ts`, `src/scene/labels.ts`
- Modify: `src/scene/SceneController.ts`
- Test: `src/scene/motion.test.ts`

**Interfaces:**
- Consumes: `SimEvent`, `buildCharacter`, `poseFor`, `WALK_CELLS_PER_SECOND`, `Vec2`.
- Produces:
```ts
export interface Walker { pos: Vec2; yaw: number; path: Vec2[] }
export function stepWalker(w: Walker, dtSeconds: number, speed?: number): Walker; // maju menyusuri path, menghadap arah jalan, membuang titik yang sudah dicapai
export function yawDelta(from: number, to: number): number;                       // selisih terpendek dalam (-π, π]
export interface LabelInfo { id: AgentId; x: number; y: number; name: string; text: string; bubble?: string } // x,y = piksel layar
// SceneController tambahan:
handleEvent(e: SimEvent): void;
onPick(cb: (id: AgentId | null) => void): void;   // klik karakter, atau klik kosong → null
labels(): LabelInfo[];                            // dihitung tiap frame untuk papan nama dan balon
```
`handleEvent`: `agent_state_changed` mengatur `path`, pose (`poseFor`), dan teks papan; `snap` menaruh agent di titik terakhir `path`; `activity:'absent'` menyembunyikan karakter. `agent_said` menampilkan balon selama `BUBBLE_SECONDS = 3`.

- [ ] **Step 1: Tes yang gagal** (fungsi murni):
  - `stepWalker` dengan `path:[{x:1.5,z:0.5}]`, `pos:{x:0.5,z:0.5}`, dt 0.1 → `pos.x ≈ 0.8` (`3 * 0.1` sel), `yaw` menghadap +x.
  - Cukup lama → `pos` sama dengan titik terakhir dan `path` kosong.
  - `dt = 0` → tidak berubah. `yawDelta(3.1, -3.1)` kecil (≈ 0.083), bukan ≈ 6.2.
- [ ] **Step 2:** `npx vitest run src/scene/motion.test.ts` → FAIL.
- [ ] **Step 3: Implementasikan.** Klik memakai `Raycaster` pada grup tiap karakter. Saat jeda, pemanggil mengirim `dt = 0`.
- [ ] **Step 4:** tes → PASS.
- [ ] **Step 5: Commit** `feat(scene): gerak, label, dan pemilihan karakter`.

### Task 10: UI React (HUD, panel, kartu pesanan)

**Files:**
- Create: `src/ui/store.ts`, `src/ui/Hud.tsx`, `src/ui/AgentPanel.tsx`, `src/ui/OrderControls.tsx`, `src/ui/Labels.tsx`, `src/ui/App.tsx`
- Modify: `src/main.tsx`
- Test: `src/ui/store.test.ts`, `src/ui/Hud.test.tsx`, `src/ui/OrderControls.test.tsx` (tes `.tsx` memakai `// @vitest-environment jsdom`)

**Interfaces:**
- Consumes: `EventSource`, `SimEvent`, `ROSTER`, `ROOM_LABELS`, `formatTime`, `AcceptCheck`, `SceneController.labels()/onPick()`.
- Produces:
```ts
export interface ActiveOrder { id: OrderId; title: string; steps: { label: string; done: boolean }[]; current: number; paused: 'istirahat' | 'rapat' | null }
export interface UiState {
  minute: number; phase: Phase;
  agents: Record<AgentId, { activity: Activity; text: string; room: RoomId | null; lastSaid?: string }>;
  order: ActiveOrder | null; selected: AgentId | null;
}
export const initialState: UiState;
export function reduce(s: UiState, e: SimEvent): UiState;
// komponen
<Hud source minute paused pixelated onPixelatedChange />       // 'Jeda'/'Lanjut', 'Ke jam istirahat' (jumpTo 720), 'Ke jam rapat' (jumpTo 900), 'Mulai ulang', kotak 'Tampilan pixel', jam formatTime
<AgentPanel def state />                                       // nama, jabatan, ruangan (ROOM_LABELS), aktivitas, kalimat terakhir
<OrderControls check order onAccept />                         // tombol 'Terima pesanan' + 3 pilihan, alasan nonaktif, kartu 'Pesanan aktif'
```
Tiga pilihan memakai judul `ORDERS`. `Labels` menggambar papan nama dan balon dari `SceneController.labels()` lewat ref (tanpa render ulang React per frame).

- [ ] **Step 1: Tes yang gagal.**
  - `reduce`: `clock_tick` mengubah `minute`/`phase`; `agent_said` mengisi `lastSaid`; `order_started` membuat `order` dengan semua `done:false`; `order_step_changed{stepIndex:2}` menandai langkah 0 dan 1 `done:true` dan `current:2`; `paused:'istirahat'` tersimpan; `order_finished` (juga `cancelled:true`) mengosongkan `order`.
  - `OrderControls`: dengan `check={{ok:false, reason:'Sedang istirahat'}}` tombol "Terima pesanan" `disabled` dan teks "Sedang istirahat" tampil; dengan `{ok:true}` memilih "Aplikasi Android (APK)" memanggil `onAccept('apk')`; saat `order` aktif tombol nonaktif dengan alasan "Pesanan lain sedang berjalan"; kartu memuat daftar langkah, langkah selesai bercentang, dan teks "Ditunda: istirahat" atau "Ditunda: rapat" sesuai `paused`.
  - `Hud`: klik "Ke jam istirahat" memanggil `source.jumpTo(720)`; "Ke jam rapat" → `jumpTo(900)`; "Mulai ulang" → `restart()`; "Jeda" → `setPaused(true)`; kotak "Tampilan pixel" memanggil `onPixelatedChange`.
- [ ] **Step 2:** `npx vitest run src/ui` → FAIL.
- [ ] **Step 3: Implementasikan** komponen dan `App`: membuat `LocalSimSource`, `SceneController`, menghubungkan `subscribe` ke `handleEvent` dan `reduce`, menerapkan `setPaused` (kirim `dt=0` ke `frame` saat jeda), memperbarui `canAcceptOrder()` tiap `clock_tick`.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5: Commit** `feat(ui): HUD, panel info, dan kontrol pesanan`.

### Task 11: Integrasi, build statis, dan pemeriksaan penerimaan

**Files:**
- Create: `scripts/smoke.mjs`, `README.md`
- Modify: `package.json` (skrip `smoke`)

**Interfaces:**
- Consumes: seluruh aplikasi dan `npm run build`.
- Produces: `scripts/smoke.mjs` (Playwright, `chromium.launch({ channel: 'chrome' })`; `msedge` jika Chrome tidak ada) yang membuka `npm run preview` di `http://localhost:4173`, menunggu 3 detik, menyimpan `smoke.png`, dan keluar dengan kode 1 jika ada `console.error`/`pageerror`.

- [ ] **Step 1: Tulis** `scripts/smoke.mjs` dan `README.md` (3 baris: pasang, `npm run dev`, `npm run build`).
- [ ] **Step 2: Jalankan** `npm test && npm run typecheck && npm run build` → semua lolos.
- [ ] **Step 3: Jalankan** `npm run preview` di satu terminal dan `npm run smoke` di terminal lain → keluar kode 0, `smoke.png` berisi kantor 3D.
- [ ] **Step 4: Pemeriksaan penerimaan manual** (spec bagian 8), pakai tombol "Ke jam istirahat" dan "Ke jam rapat" untuk mempercepat:
  1. Kantor 3D miring dengan semua ruangan, perabot, 10 agent, customer saat ada pesanan.
  2. Satu hari penuh berjalan dari datang sampai pulang, lalu mengulang.
  3. Saat istirahat semua lewat pintu ke ruang istirahat, tidak menembus dinding atau perabot, ada balon bicara.
  4. Tiap peran punya aktivitas kerja berbeda.
  5. Klik karakter membuka panel yang benar; klik kosong menutupnya.
  6. Jeda, lompat jam, dan mulai ulang berfungsi.
  7. Tiga pesanan contoh berjalan sampai selesai dan kartu langkah ikut berubah; tunda terlihat saat istirahat atau rapat.
  8. `npm test` lolos tanpa Three.js (kriteria 8).
  9. Lancar (tanpa patah-patah) di laptop dengan Chrome atau Edge terbaru.
- [ ] **Step 5: Commit** `chore: uji asap, README, dan pemeriksaan penerimaan v1`.
