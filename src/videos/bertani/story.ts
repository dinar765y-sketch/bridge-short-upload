// Timeline of the Bertani short (#13 "PETANI PERTAMA", NASKAH-13-BERTANI.md):
// RETIMED to the real narration audio (REVISI VO v2): per-shot VO durations
// measured from bertani_audio/vo01..vo10.mp3 (total 68.78 s). Final audio is
// sped up atempo 1.03 at mux time, so each shot's length is
// frames_i = round(((dur_i / 1.03) + 0.25) * 30) — 0.25 s tail pause per shot.
// Total = 2076 frames = 69.2 s at 30 fps. Captions (Bertani.tsx) are generated
// FROM the VO lines below, never from ASR: every word is captioned, numbers
// stay digits (P20).
// Camera: continuous slow push-ins spanning each shot's full new length; big
// reframes are cuts at each shot's midpoint; NO DOF anywhere (naskah
// production note: blur/DOF mati — every DOF entry is cInf 0).
export const FPS = 30;
export const TOTAL = 2076;
export type V3 = [number, number, number];

/** VO per shot — REVISI VO v2 dari NASKAH-13-BERTANI.md (jangan diubah). */
export const VO: string[] = [
  "12.000 tahun lalu, manusia kelaparan. Berburu, tapi sering pulang tangan kosong.",
  "Es mencair, dunia menghangat. Gandum liar tumbuh lebat di Bulan Sabit Subur.",
  "Seseorang menabur biji ke tanah. Bukan dibuang, tapi ditanam.",
  "Bulan berganti, biji itu tumbuh. Makanan kini menunggu manusia, bukan sebaliknya.",
  "Panen pertama tiba. Gandum dipotong, ditumbuk, disimpan dalam gerabah.",
  "Kambing dan domba dipelihara di kandang. Daging dan susu tinggal di desa.",
  "9.000 tahun lalu di Yangtze, petani menanam padi di lumpur basah.",
  "Makanan berlebih, desa membesar. Lahir tukang, pemimpin, prajurit. Peradaban dimulai.",
  "Harganya mahal: petani bekerja dari fajar sampai gelap, lebih berat dari berburu.",
  "Setiap nasi dan roti hari ini berawal dari segenggam biji itu.",
];

/** Panjang tiap shot (frame) dari durasi VO asli: vo01..vo10 =
 *  7.608/7.128/6.000/7.824/6.624/6.480/6.312/8.640/7.032/5.136 s. */
export const SHOT_LENS = [229, 215, 182, 235, 200, 196, 191, 259, 212, 157];
export const SHOT_STARTS_F = SHOT_LENS.reduce<number[]>((acc, len, i) => [...acc, i === 0 ? 0 : acc[i - 1] + SHOT_LENS[i - 1]], []);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};

// ---------------- story-progress helpers (dipakai world.ts) ----------------
/** progres 0..1 di dalam shot id pada frame f */
export const shotProg = (id: number, f: number) => clamp01((f - SHOT_STARTS_F[id - 1]) / SHOT_LENS[id - 1]);
/** shot 2: es mencair — sisa es 1 -> 0.25 sepanjang shot */
export const iceAt = (f: number) => 1 - 0.75 * shotProg(2, f);
/** shot 4: tunas tumbuh 0 -> 1 (dengan percepatan di tengah) */
export const sproutAt = (f: number) => smooth(shotProg(4, f));
/** shot 4: siklus matahari cepat — 3 putaran siang selama satu shot */
export const sunCycleAt = (f: number) => shotProg(4, f) * 3;
/** shot 5: sebagian gandum sudah terpotong (0 -> 0.55) */
export const cutAt = (f: number) => 0.55 * smooth(shotProg(5, f));
/** shot 6: ternak masuk kandang 0 -> 1 */
export const herdAt = (f: number) => smooth(clamp01((shotProg(6, f) - 0.08) / 0.8));
/** shot 9: matahari fajar -> gelap (elevasi turun, cahaya meredup) */
export const dayArcAt = (f: number) => shotProg(9, f);

// ---------------- shots ----------------
export type Light = "day" | "golden" | "dusk";
export type ShotDef = { id: number; a: number; b: number; light: Light };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 229, light: "dusk" },      // HOOK: pemburu pulang tangan kosong, senja
  { id: 2, a: 229, b: 444, light: "golden" },  // es mencair, padang gandum liar
  { id: 3, a: 444, b: 626, light: "day" },     // perempuan menabur biji (close-up tangan)
  { id: 4, a: 626, b: 861, light: "day" },     // tunas tumbuh, matahari berputar cepat
  { id: 5, a: 861, b: 1061, light: "golden" },  // panen pertama: sabit + gerabah
  { id: 6, a: 1061, b: 1257, light: "day" },    // kambing & domba masuk kandang
  { id: 7, a: 1257, b: 1448, light: "day" },   // sawah Yangtze: tanam padi di lumpur
  { id: 8, a: 1448, b: 1707, light: "day" },   // desa membesar, lumbung penuh
  { id: 9, a: 1707, b: 1919, light: "dusk" },  // petani membungkuk fajar -> gelap
  { id: 10, a: 1919, b: TOTAL, light: "golden" }, // PENUTUP: segenggam biji -> zoom out desa
];
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
/** hard cuts only (no crossfades): one layer per frame */
export const layersAt = (f: number): { id: number; alpha: number }[] => [{ id: shotAt(f).id, alpha: 1 }];

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });

// Set geography (world.ts): jalur pemburu z~9 barat; ladang gandum z -26..-4;
// petak tabur di (-6, 2); gerabah di (5.5,-1); kandang x 10..20, z -8..2;
// sawah Yangtze di (-26, 16); desa x 12..30, z -14..4; titik penutup (8, 6).
// shot 1: pemburu berjalan -12 -> -8.6 di z 9 (senja, dari barat)
// FIX framing: kamera lama di (-17,3.4,21) menatap lurus ke pohon (-14,16) —
// kanopi menutupi pemburu sepenuhnya di awal shot (temuan audit f30). Kamera
// digeser ke selatan jalur (x -10.2) supaya garis pandang bersih dari pohon.
const S1a = (f: number) => dolly([-10.2, 3.1, 22.5], [-10.6, 1.25, 9], pushK(f, 0, 0.0016), { fov: 46 });
const S1b = (f: number) => dolly([-6.9, 1.8, 14.6], [-9.9, 1.25, 9], pushK(f, 114, 0.0014), { fov: 42 });
// shot 2: padang gandum liar keemasan, es mencair di latar utara
const S2a = (f: number) => dolly([0, 2.4, 11], [0, 1.7, -14], pushK(f, 229, 0.0016), { fov: 48 });
const S2b = (f: number) => dolly([-7.5, 1.1, 0.5], [5, 1.5, -17], pushK(f, 336, 0.0018), { fov: 46 });
// shot 3: perempuan berlutut menabur di petak (-6, 2); b = close-up tangan
const S3a = (f: number) => dolly([-6, 2.1, 9.8], [-6, 0.9, 2.6], pushK(f, 444, 0.0016), { fov: 44 });
const S3b = (f: number) => dolly([-3.6, 1.7, 7.6], [-6.0, 0.75, 3.2], pushK(f, 535, 0.0012), { fov: 42 });
// shot 4: tunas di petak yang sama; perempuan berdiri menyaksikan di (-1.5, 4.5)
const S4a = (f: number) => dolly([2.5, 3.6, 13.5], [-6, 0.8, 2], pushK(f, 626, 0.0016), { fov: 46 });
const S4b = (f: number) => dolly([-2.6, 1.6, 8.6], [-4.2, 0.9, 3.0], pushK(f, 743, 0.0018), { fov: 42 });
// shot 5: panen di tepi ladang (z -5..-6), gerabah di (5.5,-1)
// FIX framing: kamera lama terlalu rapat — kedua pemotong (-3,-5) & (2.5,-6.2)
// di luar/kepotong tepi frame (temuan audit f750). Ditarik mundur + fov 50
// supaya keduanya utuh; perempuan (5,-0.4) tetap di luar frame (masuk di S5b).
const S5a = (f: number) => dolly([-0.25, 2.7, 11.5], [-0.25, 1.0, -5.8], pushK(f, 861, 0.0010), { fov: 50 });
const S5b = (f: number) => dolly([8.2, 2.0, 3.6], [1.6, 1.0, -5.6], pushK(f, 961, 0.0018), { fov: 44 });
// shot 6: ternak masuk kandang dari barat (x 4 -> 15, z -3)
const S6a = (f: number) => dolly([6.5, 2.7, 7.5], [12, 0.8, -3], pushK(f, 1061, 0.0016), { fov: 46 });
const S6b = (f: number) => dolly([12.5, 2.3, 7.0], [10.5, 0.85, -5], pushK(f, 1159, 0.0018), { fov: 44 });
// shot 7: sawah Yangtze (-26, 16), petani membungkuk menanam.
// FIX framing: plakat di (-27.3, 2.0, 16.8) + petani di (-24.6, 16.5) harus
// SELALU utuh dalam frame (plakat tak boleh kepotong tepi kiri, kepala petani
// tak boleh kepotong tepi kanan — temuan gate stills shot07, kini f1257-f1447).
// Kedua kamera ditarik mundur + look digeser ke titik tengah plakat-petani
// (x ~ -25.9), push-in diperlambat supaya margin tepi terjaga sampai akhir shot.
const S7a = (f: number) => dolly([-25.9, 2.5, 31.1], [-25.9, 1.15, 16.6], pushK(f, 1257, 0.0008), { fov: 46 });
const S7b = (f: number) => dolly([-19.9, 1.8, 27.5], [-26.0, 1.05, 16.6], pushK(f, 1352, 0.0010), { fov: 48 });
// shot 8: desa membesar — wide ke gubuk + lumbung (22,-6), lalu lebih rapat
// FIX framing: perempuan di (15,7) kepotong tepi kiri pada kamera lama
// (temuan audit f1290). Kamera + look digeser ke barat supaya dia utuh
// di dalam frame dan pemotong yang berjalan masuk frame dengan margin.
const S8a = (f: number) => dolly([12.2, 4.4, 19.8], [17.4, 1.5, -4], pushK(f, 1448, 0.0015), { fov: 48 });
const S8b = (f: number) => dolly([24.5, 2.8, 6.5], [21, 1.5, -3], pushK(f, 1577, 0.0018), { fov: 44 });
// shot 9: petani membungkuk di ladang (-2,-10), bayangan memanjang
const S9a = (f: number) => dolly([-2, 2.1, 0.5], [-2, 1.0, -5.8], pushK(f, 1707, 0.0016), { fov: 46 });
const S9b = (f: number) => dolly([3.4, 1.5, 0.5], [-2, 0.9, -5.8], pushK(f, 1813, 0.0018), { fov: 42 });
// shot 10: close-up tangan menggenggam biji di (8, 6) -> GLIDE zoom out ke desa + ladang
// FIX framing: S10a lama terlalu rapat — kepala perempuan kepotong tepi atas
// (temuan audit f1650); ditarik mundur (z 8.8 -> 11.4) supaya kepala utuh +
// ikat gandum tetap dominan. S10b: look digeser ke timur (12 -> 14) supaya
// anak (14,8) & warga (18,2.5) tidak kepotong tepi kanan di wide penutup
// (temuan audit f1770); plakat PETANI PERTAMA tetap utuh terbaca.
const S10a = (f: number) => dolly([9.5, 1.7, 11.4], [8, 1.25, 6], 1, { fov: 38 });
const S10b = (f: number) => dolly([1, 6.5, 27], [14, 1.6, -2], 1, { fov: 48 });

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 114, cut: true, s: S1b }],
  2: [{ f: 229, s: S2a }, { f: 336, cut: true, s: S2b }],
  3: [{ f: 444, s: S3a }, { f: 535, cut: true, s: S3b }],
  4: [{ f: 626, s: S4a }, { f: 743, cut: true, s: S4b }],
  5: [{ f: 861, s: S5a }, { f: 961, cut: true, s: S5b }],
  6: [{ f: 1061, s: S6a }, { f: 1159, cut: true, s: S6b }],
  7: [{ f: 1257, s: S7a }, { f: 1352, cut: true, s: S7b }],
  8: [{ f: 1448, s: S8a }, { f: 1577, cut: true, s: S8b }],
  9: [{ f: 1707, s: S9a }, { f: 1813, cut: true, s: S9b }],
  10: [{ f: 1919, s: S10a }, { f: 1954, dur: 115, s: S10b }],
};
export const camAt = (id: number, f: number): Cam => run(CAMS[id], f);

// ---------------- lens: DOF MATI TOTAL (catatan produksi naskah) ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = SHOTS.map((s) => ({ f: s.a, cInf: 0, focus: () => camAt(s.id, s.a).look }));
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i];
  return { cInf: 0, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => camAt(id, f).look;

// ---------------- caption timing (dipakai Bertani.tsx) ----------------
/** Pecah satu baris VO menjadi potongan caption: maks 9 kata per potongan
 *  (tampil <= 2 baris, 4-6 kata/baris), sisa < 4 kata digabung ke potongan
 *  terakhir. Setiap kata VO tampil tepat satu kali. */
export const captionChunks = (line: string): string[] => {
  const words = line.replace(/,/g, "").split(/\s+/).filter(Boolean);
  if (words.length <= 9) return [words.join(" ")];
  const k = Math.ceil(words.length / 9); // bagi rata: tiap potongan 5-9 kata (<= 2 baris)
  const base = Math.floor(words.length / k), rem = words.length % k;
  const chunks: string[] = [];
  let i = 0;
  for (let c = 0; c < k; c++) {
    const n = base + (c < rem ? 1 : 0);
    chunks.push(words.slice(i, i + n).join(" "));
    i += n;
  }
  return chunks;
};
/** Potongan caption aktif pada frame f + progres kata di dalam shot. */
export const captionAt = (f: number): { text: string; shot: number } => {
  const s = shotAt(f);
  const line = VO[s.id - 1];
  const totalWords = line.replace(/,/g, "").split(/\s+/).filter(Boolean).length;
  const chunks = captionChunks(line);
  const prog = (f - s.a) / (s.b - s.a);
  let acc = 0;
  for (const c of chunks) {
    const w = c.split(/\s+/).length;
    acc += w / totalWords;
    if (prog <= acc) return { text: c, shot: s.id };
  }
  return { text: chunks[chunks.length - 1], shot: s.id };
};
