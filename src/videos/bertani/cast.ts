// Bertani cast (#13 PETANI PERTAMA): karakter toon 2D di dunia 3D, digerakkan
// WAJIB lewat kit R5 (./character_kit.js + aksi ./r5actions.js)
// dengan driver lokal pola r5driver.ts Pompeii: frame() kit -> FrontOpts/
// SideOpts toon.ts. Beat per karakter per shot ada di BEATS bawah (format
// r5beats: {t, action, emotion, walk?}). Idle kit (napas/kedip/geser berat)
// selalu aktif dari Character; transisi aksi di-blend oleh spring kit.
import * as THREE from "three";
import { Pen, bodyFront, bodySide, townsfolk, KID, fxContact, Outfit, Expr, FrontOpts, SideOpts } from "../bridge/toon";
import { Pool, Actor, Fx, type Place, type FxPlace, type Stage, type CamInfo } from "../bridge/cast";
import { Character, reactTo, LOOPS } from "./character_kit";
import "./r5actions"; // side effect: daftarkan carry/pull/trace/brush/shield + duck/bowDeep/pushHeavy
import { stepPhase } from "./rig";
import { FPS, SHOTS } from "./story";

export { Pool, Actor, Fx };
export type { Place, FxPlace, Stage, CamInfo };

// ---- aksi kustom Bertani (di-port ke format kit via LOOPS, pola r5actions) ----
// sow: menabur biji — lengan kanan menyapu menyamping berulang, badan condong.
if (!LOOPS.sow) LOOPS.sow = (t: number) => ({ lean: .28, head: .25, crouch: .30,
  shR: 1.15 + .45 * Math.sin(t * 2.4), elR: .35 + .25 * Math.sin(t * 2.4 + 1.2),
  shL: .5, elL: .9 });
// plantRice: membungkuk menanam bibit padi — tekuk dalam + lengan turun bergantian.
if (!LOOPS.plantRice) LOOPS.plantRice = (t: number) => ({ lean: .42 + .14 * Math.sin(t * 1.7), head: .30,
  crouch: .28 + .10 * Math.sin(t * 1.7),
  shR: 1.45 + .30 * Math.sin(t * 1.7), elR: .25,
  shL: 1.30 + .30 * Math.sin(t * 1.7 + 2.0), elL: .30 });

// ---------------- beats (format r5beats) ----------------
type Beat = { t: number; action: string; emotion: string; event?: string; dir?: number; walk?: { dist: number; speed: number; mode: string } };
const BEATS: Record<number, Record<number, Beat[]>> = {
  1: { // pemburu pulang tangan kosong, lelah (senja)
    11: [{ t: 0, action: "walk", emotion: "tired", walk: { dist: 3.4, speed: 0.55, mode: "walk" } },
         { t: 5.0, action: "slump", emotion: "sad" }],
  },
  3: { // perempuan menabur biji dengan sengaja
    21: [{ t: 0.2, action: "sow", emotion: "determined" },
         { t: 3.2, action: "sow", emotion: "serious" }],
  },
  4: { // perempuan menyaksikan tunas tumbuh
    21: [{ t: 0, action: "lookUp", emotion: "awe" },
         { t: 2.2, action: "nod", emotion: "happy" },
         { t: 3.8, action: "point", emotion: "happy" }],
  },
  5: { // panen: dua pemotong (loop dig = ayunan alat tangan) + perempuan menuang biji ke gerabah (pour)
    31: [{ t: 0, action: "dig", emotion: "serious" }],
    32: [{ t: 0.4, action: "dig", emotion: "serious" }],
    21: [{ t: 0.6, action: "pour", emotion: "serious" },
         { t: 3.4, action: "pour", emotion: "serious" }],
  },
  6: { // penggembala menggiring ternak masuk kandang
    32: [{ t: 0, action: "beckon", emotion: "neutral" },
         { t: 1.1, action: "walk", emotion: "neutral", walk: { dist: 8.0, speed: 1.7, mode: "walk" } }],
  },
  7: { // petani menanam padi di lumpur Yangtze
    31: [{ t: 0.2, action: "plantRice", emotion: "serious" }],
  },
  8: { // desa sibuk: angkut, cangkul, angkat ke lumbung, anak melambai
    32: [{ t: 0, action: "walk", emotion: "neutral", walk: { dist: 6.5, speed: 1.05, mode: "walk" } },
         { t: 0.1, action: "carry", emotion: "neutral" }],
    33: [{ t: 0.3, action: "dig", emotion: "serious" }],
    34: [{ t: 0, action: "lift", emotion: "neutral" },
         { t: 2.0, action: "carry", emotion: "neutral" }],
    35: [{ t: 0.5, action: "wave", emotion: "happy" },
         { t: 3.2, action: "celebrate", emotion: "happy" }],
    36: [{ t: 0, action: "walk", emotion: "neutral", walk: { dist: 5.0, speed: 0.9, mode: "walk" } }],
    21: [{ t: 1.0, action: "point", emotion: "happy" }],
  },
  9: { // petani pertama membungkuk bekerja sampai gelap
    31: [{ t: 0, action: "dig", emotion: "tired" },
         { t: 4.6, action: "slump", emotion: "tired" }],
  },
  10: { // perempuan menggenggam biji (lift -> receiveItem tahan di depan dada; ikat gandum = fx di titik tangan)
    21: [{ t: 0, action: "lift", emotion: "serious" },
         { t: 1.6, action: "receiveItem", emotion: "happy" }],
    33: [{ t: 0.5, action: "dig", emotion: "serious" }],
    35: [{ t: 2.6, action: "wave", emotion: "happy" }],
  },
};

// ---------------- driver R5 (pola pompeii/r5driver.ts) ----------------
const RAD = 180 / Math.PI;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const kFrom = (arm: number, full: number) => clamp01((arm - 0.12) / (full - 0.12));
const EMOTION_TO_EXPR: Record<string, Expr> = {
  neutral: "neutral", serious: "stern", sad: "sad", grief: "sad",
  fear: "nervous", panic: "shock", shocked: "shock", awe: "shock",
  determined: "stern", tired: "dazed", happy: "smile_closed", laugh: "laugh",
  smug: "smile", curious: "neutral", thinking: "neutral", surprised: "shock", angry: "stern",
};
export interface DriveResult {
  fo: Partial<FrontOpts>; so: Partial<SideOpts>;
  sx: number; sy: number; worldX: number; yOff: number;
  pickK?: number; activeAction: string;
}
export function drive(whoI: number, shotId: number, f: number, stride = 1): DriveResult {
  const beats = BEATS[shotId]?.[whoI] ?? [];
  const start = SHOTS[shotId - 1]?.a ?? 0;
  const lt = Math.max(0, (f - start) / FPS);
  const ch = new (Character as any)({ name: `b${shotId}w${whoI}`, seed: shotId * 100 + whoI, x: 0, facing: 1 });
  let kx = 0;
  for (const b of beats) {
    if (b.event) {
      ch.emote(b.emotion, { at: b.t });
      reactTo(ch, { t: b.t, type: b.event, dir: b.dir ?? 1 });
    } else if (b.action === "walk" || b.action === "run") {
      ch.emote(b.emotion, { at: b.t });
      kx += b.walk?.dist ?? 0;
      ch.walkTo(kx, { at: b.t, speed: b.walk?.speed ?? 0.9, mode: b.walk?.mode ?? "walk" });
    } else if (b.action === "walkPanic" || b.action === "pullCart") {
      ch.emote(b.emotion, { at: b.t });
      kx += b.walk?.dist ?? 0;
      ch.walkTo(kx, { at: b.t, speed: b.walk?.speed ?? 0.9, mode: b.walk?.mode ?? (b.action === "pullCart" ? "walk" : "run") });
      ch.play(b.action, { at: b.t });
    } else {
      ch.emote(b.emotion, { at: b.t });
      ch.play(b.action, { at: b.t });
    }
  }
  const dt = 1 / FPS;
  for (let i = 0, steps = Math.max(1, Math.ceil(lt / dt)); i < steps; i++) ch.update(dt);
  const fr = ch.frame();
  const ang = fr.ang, face = fr.face;
  const active: string = fr.act || "idle";
  const shR = ang.shR, shL = ang.shL, elR = ang.elR;
  const maxArm = Math.max(shR, shL);
  const fo: Partial<FrontOpts> = {};
  const so: Partial<SideOpts> = {};
  fo.headTilt = clamp(ang.head * RAD, active === "coverHead" || active === "cower" ? -12 : -35, active === "coverHead" || active === "cower" ? 12 : 35);
  const TILT_CAP =
    active === "fall" ? 90 : active === "getUp" ? 55 : active === "stumble" ? 18 :
    active === "flinch" ? 10 : active === "coverHead" || active === "cower" ? 8 :
    active === "brushDust" ? 14 : active === "digReveal" ? 16 :
    active === "pourBucket" ? 20 :
    active === "plantRice" ? 30 : // Bertani: tekuk menanam padi HARUS terbaca (loop lean .42-.56 rad)
    active === "sow" ? 20 : 12; // Bertani: condong menabur
  fo.tilt = clamp((ang.lean + ang.chest) * RAD, -TILT_CAP, TILT_CAP);
  fo.blink = face.eye < 0.55 ? clamp01(1 - face.eye) : 0;
  so.blink = fo.blink;
  fo.mouthK = face.mouth;
  const shape = face.shape;
  fo.mouthShape = shape === "A" || shape === "O" || shape === "E" ? shape : "closed";
  so.mouthShape = fo.mouthShape;
  fo.browLift = clamp(-6 * face.brow, -12, 6);
  so.browLift = fo.browLift;
  fo.hatLag = 0.8;
  so.hatLag = 0.8;
  fo.look = clamp(face.px, -1.2, 1.2) * 7;
  let expr: Expr = EMOTION_TO_EXPR[fr.emotion] || "neutral";
  if (face.mouth > 0.7 && face.brow > 0.5) expr = "shock";
  else if (face.smile < -0.5) expr = "sad";
  fo.expr = expr;
  so.expr = expr;
  let walkActive = false;
  for (const b of beats) {
    if (b.walk && (b.action === "walk" || b.action === "run" || b.action === "walkPanic" || b.action === "pullCart")) {
      const dur = (b.walk.dist ?? 0) / (b.walk.speed ?? 0.9);
      if (lt >= b.t && lt <= b.t + dur + 0.15) { walkActive = true; break; }
    }
  }
  const moving = walkActive || ch.speed > 0.06;
  if (moving) {
    const mode = ch.gait.mode === "run" ? "run" : "march";
    const ph = stepPhase(fr.x, stride, mode);
    fo.mode = "march";
    so.mode = mode;
    fo.phase = ph;
    so.phase = ph;
    if (mode === "run") so.stomp = 1.2;
    if (mode === "run") fo.lift = 120;
  } else if (active === "fall") {
    fo.mode = "fall";
    so.mode = "stand";
  } else if (active === "pushHeavy" || active === "pull" || active === "trace") {
    so.mode = "push";
    so.pose = kFrom(shR, 1.55);
  } else if (active === "row") {
    so.mode = "row";
  } else if (active === "write") {
    so.mode = "stand";
  } else if (active === "kneel" || active === "kneelPray" || active === "digReveal") {
    fo.mode = "sit";
    so.mode = "sit";
  }
  fo.shield = false; fo.cover = false; fo.torn = false; fo.point = false; fo.reach = false;
  fo.shieldK = undefined; fo.coverK = undefined; fo.tornK = undefined;
  fo.pointK = undefined; fo.reachK = undefined; fo.liftK = undefined;
  fo.waveK = undefined; fo.wave = undefined; fo.sweepK = undefined;
  let pickK: number | undefined;
  switch (active) {
    case "shield":
    case "lookThrough":
      fo.shield = true; fo.shieldK = kFrom(maxArm, 2.0); break;
    case "coverHead":
    case "cower":
    case "shock":
    case "flinch":
      fo.cover = true; fo.coverK = kFrom(maxArm, 2.2); so.coverK = fo.coverK; break;
    case "point":
      fo.point = true; fo.pointK = kFrom(shR, 1.5); so.pointK = fo.pointK; break;
    case "handOver":
      fo.reach = true; fo.reachK = kFrom(shR, 1.54); break;
    case "receiveItem":
      fo.reach = true; fo.reachK = kFrom(shR, 1.31); break;
    case "readScroll":
      fo.reach = true; fo.reachK = kFrom(shR, 1.31); fo.prop = "letter"; break;
    case "pourDown":
      fo.liftK = Math.min(kFrom(shR, 1.5), 0.8); break;
    case "pourHold":
      fo.liftK = Math.min(kFrom(shR, 1.5), 0.8); break;
    case "pourBucket":
      fo.liftK = Math.min(kFrom(shR, 2.27), 0.8); break;
    case "brushDust":
      fo.reach = true; fo.reachK = kFrom(shR, 1.22);
      fo.sweepK = clamp((shR - 1.22) / 0.17, -1, 1); fo.prop = "brush"; fo.touch = true; break;
    case "digReveal":
      fo.reach = true; fo.reachK = kFrom(shR, 1.57); fo.touch = true; break;
    case "wave":
      fo.waveK = kFrom(shR, 2.7); fo.wave = clamp01(0.5 + (shR - 2.7) / 0.9); so.waveK = fo.waveK; break;
    case "lift":
    case "carry":
      fo.liftK = kFrom(shR, 1.5); break;
    case "pour":
      fo.liftK = Math.min(kFrom(shR, 1.5), 0.8); break;
    case "write":
      fo.reach = true; fo.reachK = kFrom(shR, 0.95);
      fo.sweepK = clamp((elR - 1.1) / 0.15, -1, 1); break;
    case "brush":
      fo.reach = true; fo.reachK = kFrom(shR, 1.1);
      fo.sweepK = clamp((shR - 1.0) / 0.2, -1, 1); break;
    case "trace":
      fo.reach = true; fo.reachK = kFrom(shR, 1.55);
      fo.sweepK = clamp((shR - 1.2) / 0.15, -1, 1); break;
    case "dig":
      pickK = clamp01((shR - 0.9) / (2.55 - 0.9)); break;
    case "sow": // kustom Bertani: tangan menyapu menabur, biji jatuh digambar sebagai fx di stage
      fo.reach = true; fo.reachK = kFrom(shR, 1.6);
      fo.sweepK = clamp((shR - 1.15) / 0.45, -1, 1); break;
    case "plantRice": // kustom Bertani: tangan turun ke lumpur menanam bibit
      fo.reach = true; fo.reachK = kFrom(shR, 1.75); fo.touch = true; break;
    case "pushHeavy":
    case "pull":
      fo.reach = true; fo.reachK = kFrom(shR, 1.4); break;
    case "stumble":
      fo.torn = true; fo.tornK = kFrom(maxArm, 1.7); break;
    default:
      break;
  }
  if (typeof fo.prop === "string" && so.prop === undefined) so.prop = fo.prop;
  return { fo, so, sx: 1, sy: clamp(1 - ang.crouch * 0.12, 0.85, 1), worldX: fr.x, yOff: 0, pickK, activeAction: active };
}

// ---------------- outfits (neolitikum: kulit + tenun tanah, rambut, tanpa topi modern) ----------------
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => ({ ...townsfolk(v), hat: "hair" as const, dress: undefined }));
const HUNTER = { ...townsfolk(5), hat: "hair" as const, hair: "#241a12", jacket: "#6b4a2f", dress: undefined }; // pemburu: kulit cokelat tua
const WOMAN = { ...townsfolk(4), hat: "hair" as const, hair: "#160f0a", jacket: "#a8542f", dress: undefined }; // penabur: tenun terakota
const FARMER_A = { ...townsfolk(2), hat: "hair" as const, hair: "#2a2018", jacket: "#7a6a35", dress: undefined };
const FARMER_B = { ...townsfolk(0), hat: "hair" as const, hair: "#33241a", jacket: "#5d6e46", dress: undefined };
const VILLAGER_C = { ...townsfolk(1), hat: "hair" as const, hair: "#201812", jacket: "#8a5a30", dress: undefined };
const VILLAGER_D = { ...townsfolk(3), hat: "hair" as const, hair: "#2a1c10", jacket: "#946b4a", dress: undefined };
const VILLAGER_E = { ...townsfolk(5), hat: "hair" as const, hair: "#1c130c", jacket: "#707a52", dress: undefined };

// ---------------- sprite plumbing (pola pompeii/cast.ts) ----------------
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const CONTACT: [number, number, number] = [0.2, 0.21, 0.33];
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};
type Who = { i: number; o: Outfit; okey: string };
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place => {
  const tmp = new THREE.Vector3();
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, seed }, s2: SideOpts = { ...so, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror,
    yaw: Math.atan2(cam.pos.x - x, cam.pos.z - z),
    draw: (p: Pen) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};
const blob = (out: Stage, x: number, y: number, z: number, sc = 1) => {
  const cc = hexOf(CONTACT, 1);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p: Pen) => fxContact(p, cc), x, y: y + 0.022, z, w: 0.52 * sc, h: 0.4 * sc, flat: true, rot: 0 });
};
/** titik biji jatuh (shot 3) / butir gandum di tangan (shot 10): fx kanvas kecil */
const seedDots = (out: Stage, cx: number, cy: number, cz: number, t: number, n = 5) => {
  for (let i = 0; i < n; i++) {
    const ph = (t * 0.55 + i * 0.19 + hh(i, 7) * 0.1) % 1;
    out.fx.push({
      key: "seed|dot", cw: 64, ch: 64,
      draw: (p: Pen) => { p.ell(32, 32, 7, 10, "#8a6a30", 3); },
      x: cx + Math.sin(i * 2.3) * 0.16, y: cy - ph * 0.75, z: cz + Math.cos(i * 1.7) * 0.1, w: 0.09, h: 0.09, rot: 0,
    });
  }
};
const wheatBundle = (out: Stage, x: number, y: number, z: number) => {
  out.fx.push({
    key: "wheat|bundle", cw: 256, ch: 320,
    draw: (p: Pen) => {
      for (let i = 0; i < 9; i++) {
        const bx = 128 + (i - 4) * 16;
        p.stroke([[bx, 310], [bx + (i - 4) * 7, 90]], 7, "#c9a227");
        for (let j = 0; j < 4; j++) {
          p.ell(bx + (i - 4) * 7 - 9, 78 - j * 16, 8, 13, "#e3bc45", 2.5);
          p.ell(bx + (i - 4) * 7 + 9, 70 - j * 16, 8, 13, "#d9ae35", 2.5);
        }
      }
    },
    x, y, z, w: 0.62, h: 0.78, rot: 0,
  });
};

/** semua karakter berwajah di shot `id` pada waktu t (detik global) */
export const bertaniStage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const f = Math.round(t * FPS);
  const put = (who: Who, x: number, y: number, z: number, fo: FrontOpts, scale = 1, opts: { dx?: number; dz?: number; so?: SideOpts } = {}) => {
    const { dx = 0, dz = 1, so = {} } = opts;
    const drv = drive(who.i, id, f, so.stride ?? 1);
    const fo2: FrontOpts = { ...fo, ...drv.fo };
    const so2: SideOpts = { ...so, ...drv.so };
    if (so2.mode === undefined && (fo2.mode === "stand" || fo2.mode === "sit" || fo2.mode === "march")) so2.mode = fo2.mode;
    if (so2.prop === undefined && fo2.prop !== undefined) so2.prop = fo2.prop;
    if (so2.touch === undefined && fo2.touch !== undefined) so2.touch = fo2.touch;
    const wx = x + drv.worldX * dx;
    const wz = z + drv.worldX * dz;
    const wy = y + drv.yOff;
    if (drv.pickK !== undefined && Array.isArray(fo2.prop) && fo2.prop[0] === "pick") fo2.prop = ["pick", drv.pickK];
    const view = viewOf(cam, wx, wz, dx, dz);
    const pl = person(cam, who, wx, wy, wz, view, fo2, so2, scale);
    pl.sx = drv.sx;
    pl.sy = drv.sy;
    out.places.push(pl);
    blob(out, wx, wy, wz, scale);
  };
  switch (id) {
    case 1: { // pemburu berjalan pulang dari barat, tangan kosong, bahu turun
      put({ i: 11, o: HUNTER, okey: "hunter" }, -12, 0, 9, { mode: "stand", expr: "sad", headTilt: 14 }, 1.3,
        { dx: 1, dz: 0, so: { stride: 0.9 } });
      break;
    }
    case 2: break; // lanskap saja: gandum liar + es mencair (naskah tak menyebut orang)
    case 3: { // perempuan BERLUTUT (mode sit) menabur di petak; biji jatuh = fx di dekat tangan
      put({ i: 21, o: WOMAN, okey: "woman" }, -6, 0, 3.4, { mode: "sit", expr: "stern" }, 1.35,
        { dx: 0, dz: -1 });
      seedDots(out, -6.55, 0.95, 2.75, t);
      break;
    }
    case 4: { // perempuan berdiri di tepi petak menyaksikan tunas
      put({ i: 21, o: WOMAN, okey: "woman" }, -3.4, 0, 3.8, { mode: "stand", expr: "shock" }, 1.3,
        { dx: -0.7, dz: -0.7 });
      break;
    }
    case 5: { // dua pemotong di tepi ladang + perempuan menuang biji ke gerabah
      put({ i: 31, o: FARMER_A, okey: "fa" }, -3, 0, -5, { mode: "stand", expr: "stern", prop: ["pick", 0] }, 1.3,
        { dx: 0.3, dz: -1 });
      put({ i: 32, o: FARMER_B, okey: "fb" }, 2.5, 0, -6.2, { mode: "stand", expr: "stern", prop: ["pick", 0] }, 1.3,
        { dx: -0.3, dz: -1 });
      put({ i: 21, o: WOMAN, okey: "woman" }, 5.0, 0, -0.4, { mode: "stand", expr: "stern", prop: "jug" }, 1.12,
        { dx: -0.6, dz: -0.8 });
      break;
    }
    case 6: { // penggembala berjalan di belakang ternak (ternak = dunia 3D di world.ts)
      put({ i: 32, o: FARMER_B, okey: "fb" }, 5.6, 0, -9.4, { mode: "stand", expr: "neutral" }, 1.3,
        { dx: 1, dz: 0.25, so: { stride: 1.0 } });
      break;
    }
    case 7: { // petani membungkuk menanam padi di tengah sawah berlumpur (hadap kamera: tekuk + tangan terbaca)
      put({ i: 31, o: FARMER_A, okey: "fa" }, -24.6, 0, 16.5, { mode: "stand", expr: "stern" }, 1.35,
        { dx: 0.3, dz: 1 });
      break;
    }
    case 8: { // desa sibuk: angkut gandum, cangkul, angkat ke lumbung, anak, warga melintas
      put({ i: 32, o: FARMER_B, okey: "fb" }, 12.5, 0, 0.5, { mode: "stand", expr: "neutral", prop: "jug" }, 1.15,
        { dx: 1, dz: -0.2 });
      put({ i: 33, o: VILLAGER_C, okey: "vc" }, 18, 0, 2.5, { mode: "stand", expr: "stern", prop: ["pick", 0] }, 1.1,
        { dx: 0, dz: -1 });
      put({ i: 34, o: VILLAGER_D, okey: "vd" }, 21.5, 0, -3.4, { mode: "stand", expr: "neutral", prop: "jug" }, 1.15,
        { dx: 0, dz: -1 });
      put({ i: 35, o: KID, okey: "kid" }, 17, 0, 5, { mode: "stand", expr: "laugh" }, 0.72,
        { dx: -0.4, dz: -0.9 });
      put({ i: 36, o: VILLAGER_E, okey: "ve" }, 26, 0, 3.5, { mode: "stand", expr: "neutral" }, 1.1,
        { dx: -1, dz: 0 });
      put({ i: 21, o: WOMAN, okey: "woman" }, 15, 0, 7, { mode: "stand", expr: "smile_closed" }, 1.2,
        { dx: 0.6, dz: -0.8 });
      break;
    }
    case 9: { // petani pertama membungkuk bekerja di ladang sampai gelap
      put({ i: 31, o: FARMER_A, okey: "fa" }, -2, 0, -5.8, { mode: "stand", expr: "dazed", prop: ["pick", 0] }, 1.35,
        { dx: 0.2, dz: -1 });
      break;
    }
    case 10: { // perempuan menggenggam seikat gandum di dada; desa hidup di latar
      put({ i: 21, o: WOMAN, okey: "woman" }, 8, 0, 6, { mode: "stand", expr: "smile_closed" }, 1.45,
        { dx: 0, dz: 1 });
      wheatBundle(out, 8.05, 1.02, 6.45);
      put({ i: 33, o: VILLAGER_C, okey: "vc" }, 18, 0, 2.5, { mode: "stand", expr: "stern", prop: ["pick", 0] }, 1.0,
        { dx: 0, dz: -1 });
      put({ i: 35, o: KID, okey: "kid" }, 14, 0, 8, { mode: "stand", expr: "laugh" }, 0.72,
        { dx: -0.3, dz: -0.9 });
      break;
    }
    default: break;
  }
  return out;
};
export { FPS, SHOTS };
