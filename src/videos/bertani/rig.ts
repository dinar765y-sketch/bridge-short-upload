// rig.ts — Pompeii R4: deterministic spring rig (L 14:23 / 14:25 / 14:26).
//
// SEMUA gerak adalah fungsi murni dari (frame, seed): tanpa Math.random,
// tanpa state ref, tanpa Date. Remotion merender frame paralel / tidak
// berurutan, jadi tiap nilai dihitung ulang dari f=0 (atau dari awal shot)
// setiap kali dipanggil — hasilnya identik di render mana pun.
//
// Aturan 27: tiap sendi digerakkan spring (antisipasi -> aksi -> overshoot
// -> settle); sendi anak menunda dari induk (secondary motion); mulut ikut
// envelope suara; pose tak pernah diam > 0,5 dtk (idle floor).
// Aturan 28: langkah sinkron dengan kecepatan dunia (stepPhase).
// Aturan 29: wajah di luar pita subtitle (diperiksa skrip QA, bukan di sini).
import { FPS } from "./story";

/** hash deterministik 0..1 (pola yang sama dengan hh() di cast.ts). */
export const hash01 = (i: number, s = 0): number => {
  const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Fungsi spring L (verbatim, 14:23): semi-implicit Euler.
 *  k = kekakuan (default 140), c = redaman (default 16).
 *  k=140, c=16 -> omega = sqrt(140) ≈ 11,8 rad/dtk, zeta = 16/(2*11,8) ≈ 0,68
 *  (underdamped ringan: overshoot ~5% lalu settle ~0,5 dtk).
 *  Untuk overshoot yang TERLIHAT di momen impact (hentakan kaki, kendi,
 *  serahan roti) pakai c = 8..10 (zeta ≈ 0,34..0,42, overshoot ~25-33%). */
export type SpringState = { x: number; v: number };
export const springStep = (
  s: SpringState,
  target: number,
  dt: number,
  k = 140,
  c = 16,
): number => {
  const a = k * (target - s.x) - c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
  return s.x;
};

/** Simulasi spring maju dari frame `a` (awal shot) sampai frame `f`.
 *  Keadaan awal: x = target(a) (pose sudah di target saat shot dimulai —
 *  tidak ada transisi antar-cut; cut adalah diskontinuitas yang wajar),
 *  v = 0. Target adalah fungsi murni dari nomor frame g.
 *  Dipakai untuk SETIAP sendi: sudut = spr(target, f, a). */
export const springShot = (
  targetAt: (g: number) => number,
  f: number,
  a: number,
  k = 140,
  c = 16,
): number => {
  const dt = 1 / FPS;
  const s: SpringState = { x: targetAt(a), v: 0 };
  for (let g = a + 1; g <= f; g++) springStep(s, targetAt(g), dt, k, c);
  return s.x;
};

/** Alias pendek untuk dipakai di cast.ts: spr(g => <target>, f, A). */
export const spr = (
  targetAt: (g: number) => number,
  f: number,
  a: number,
  k = 140,
  c = 16,
): number => springShot(targetAt, f, a, k, c);

/** Noise halus deterministik (pengganti noise() L yang tidak deterministik):
 *  jumlah 3 sinus dengan fase dari hash seed — mulus, periodik, 0..1. */
export const noise1 = (t: number, seed: number): number => {
  const p1 = hash01(seed, 1) * Math.PI * 2;
  const p2 = hash01(seed, 2) * Math.PI * 2;
  const p3 = hash01(seed, 3) * Math.PI * 2;
  return (
    0.5 +
    0.28 * Math.sin(t * 0.5 + p1) +
    0.15 * Math.sin(t * 1.1 + p2) +
    0.07 * Math.sin(t * 2.3 + p3)
  );
};

/** Kedip deterministik (L 14:25: 0,12 dtk tiap 2–4 dtk; pola LID bridge/cast.ts).
 *  Jadwal: celah 60–120f (2–4 dtk) dari hash karakter; durasi 4f
 *  (0,5 / 1 / 1 / 0,5 = setengah-tutup / tutup / tutup / setengah-tutup).
 *  `swaps` = nomor frame absolut saat ekspresi berganti — kedip juga
 *  dipasang melintasi tiap swap (LEAD 2f sebelum swap) agar pergantian
 *  ekspresi tersembunyi di balik kedipan (pola bridge lidAt).
 *  Dijamin TIDAK berkedip pada f < 8 (frame hook f0 harus mata terbuka). */
const LID = [0.5, 1, 1, 0.5];
export const blinkAt = (f: number, i: number, swaps: number[] = []): number => {
  if (f < 8) return 0;
  for (const ts of swaps) {
    const k = f - (ts - 2) + 1;
    if (k >= 0 && k < 4) return LID[k];
  }
  // Jadwal periodik: jalan mundur dari f=0 mengakumulasi celah.
  let s = Math.round(-60 * hash01(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(60 + 60 * hash01(i * 31 + n, 13)); // celah 60–120f
  }
  return 0;
};

/** Geser berat badan (L 14:25: tiap 1,2–2,2 dtk) — sisi yang dituju (+1/-1).
 *  Target tilt digeser ke sisi ini; spring di put() yang menghaluskannya.
 *  Jadwal deterministik dari hash karakter (celah 36–66f). */
export const shiftSideAt = (f: number, i: number): number => {
  let s = Math.round(20 * hash01(i, 5));
  let side = hash01(i, 6) > 0.5 ? 1 : -1;
  for (let n = 0; s <= f && n < 400; n++) {
    const next = s + Math.round(36 + 30 * hash01(i * 17 + n, 21));
    if (f < next) return side;
    s = next;
    side = -side;
  }
  return side;
};

/** Napas (L 14:25 verbatim): 0,25 Hz, ±0,01 m — offset Y torso.
 *  Diterapkan sebagai offset y karakter di put() (seluruh sprite naik-turun
 *  1 cm; bayangan kontak ikut — 1 cm tidak terlihat). */
export const breathAt = (t: number): number =>
  Math.sin(t * 2 * Math.PI * 0.25) * 0.01;

/** Denyut squash & stretch (L 14:25 potongan 1).
 *  `events` = momen impact per aksi: { f: frame kejadian, amp: +meregang /
 *  -menekan, decay: frame peluruhan (default 6f ≈ 0,2 dtk) }.
 *  Mengembalikan impact pada frame f (jumlah pulsa yang meluruh) — lalu
 *  s = 1 + impact * 0.12; sx = 1/s, sy = s (jaga volume). */
export const impactAt = (
  f: number,
  events: { f: number; amp: number; decay?: number }[],
): number => {
  let imp = 0;
  for (const e of events) {
    const d = f - e.f;
    if (d < 0) continue;
    imp += e.amp * Math.exp(-d / (e.decay ?? 6));
  }
  return imp;
};

/** Fase langkah untuk Aturan 28 (kaki menapak, bukan treadmill).
 *  `dist` = jarak yang sudah ditempuh (meter); `stride` = pengali panjang
 *  langkah (1 = 0,8 m/langkah); `mode` = march/run.
 *  Kinematika toon.ts bodySide: satu siklus = 2 langkah; kaki stance
 *  bergerak mundur S meter selama fraksi stance siklus (march 50%, run
 *  35%) — agar kaki menapak (kecepatan relatif tanah = 0), badan harus
 *  menempuh S/fraksi per siklus: march 0,8/0,5 = 1,6 m/siklus;
 *  run 0,8/0,35 = 2,286 m/siklus. Jadi fase (siklus) = dist / (m/siklus).
 *  KUNCI: fase SELALU diturunkan dari JARAK tempuh, bukan dari waktu —
 *  bila posisi pakai prog (smoothstep), fase ikut melambat/mencepat
 *  bersamanya sehingga kaki tetap menapak di tiap frame. */
export const stepPhase = (dist: number, stride: number, mode: "march" | "run" = "march"): number =>
  mode === "run" ? dist / ((0.8 / 0.35) * stride) : dist / ((0.8 / 0.5) * stride);

/** Target osilasi midpoint-sine (teknik §7a.3 audit toon.ts): K berdenyut di
 *  sekitar `mid` ± `amp` dengan frekuensi sudut w (rad/dtk), dimulai dari
 *  `mid` di frame `a` (kontinu dengan ramp sebelumnya bila ramp berakhir
 *  di `mid`). Dipakai sebagai TARGET spring — spring menambah lag +
 *  overshoot di atasnya. */
export const oscTarget = (
  g: number,
  a: number,
  mid: number,
  amp: number,
  w: number,
): number => mid + amp * Math.sin(((g - a) / FPS) * w);
