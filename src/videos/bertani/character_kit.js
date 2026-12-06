'use strict';
/**
 * character_kit.js  -  pustaka akting karakter stick-figure 2D (JS murni, tanpa dependensi)
 *
 * Isi: rig bersendi (kepala, badan 2 ruas, lengan bahu-siku, kaki IK), fisika spring per sendi,
 * tabel emosi->wajah, lapisan hidup (napas, kedip, geser berat badan), mulut mengikuti kata,
 * gait ground-locked, perpustakaan aksi, sistem reaksi terhadap kejadian, linter beat,
 * linter aksi, analyzer, dan renderer SVG untuk pratinjau.
 *
 * KONVENSI
 *  - Dunia: y ke atas, satuan ~meter, tinggi karakter ~1.15, ground y=0.
 *  - Sudut dalam radian, relatif "ke depan" (arah hadap). Lengan: 0 = menggantung ke bawah,
 *    +PI/2 = lurus ke depan, +PI = lurus ke atas. Siku: + = menekuk ke depan/atas.
 *  - lean: + = condong ke depan. head: + = kepala miring ke depan. crouch 0..1.
 *  - Wajah: eye 0..1, brow -1..1, slope -1(sedih)..+1(marah), mouth 0..1, smile -1..1.
 */

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ rig
const DIM = { thigh: 0.24, shin: 0.24, torso: 0.30, neck: 0.04, head: 0.19, upper: 0.20, fore: 0.20, hipH: 0.43 };

// [kekakuan k, rasio redam zeta]  zeta rendah = overshoot (follow-through)
const SPR = {
  lean: [140, .50], chest: [90, .45], head: [70, .40], nod: [120, .60], turn: [120, .60],
  shL: [130, .42], elL: [110, .42], shR: [130, .42], elR: [110, .42],
  crouch: [150, .60], rx: [100, .70], bodyRot: [70, .55], sq: [200, .40],
  eye: [500, .9], brow: [350, .7], slope: [300, .8], mouth: [450, .8], smile: [250, .8], px: [600, .9], py: [600, .9],
  bLean: [60, 1], bHead: [60, 1], bCrouch: [60, 1], bSh: [60, 1],
};
const BODY = ['lean', 'chest', 'head', 'nod', 'turn', 'shL', 'elL', 'shR', 'elR', 'crouch', 'rx', 'bodyRot'];
const FACE = ['eye', 'brow', 'slope', 'mouth', 'smile', 'px', 'py'];
const REST = { lean: 0.03, chest: 0, head: 0, nod: 0, turn: 0, shL: 0.08, elL: 0.15, shR: 0.08, elR: 0.15, crouch: 0, rx: 0, bodyRot: 0, sq: 0, eye: .85, brow: 0, slope: 0, mouth: 0, smile: .05, px: 0, py: 0, bLean: 0, bHead: 0, bCrouch: 0, bSh: 0 };

// ------------------------------------------------------------------ emosi
// energy: pengali kecepatan & amplitudo lapisan hidup. lean/head/crouch/sh: bias postur.
const EMOTIONS = {
  neutral:    { eye: .85, brow: 0,   slope: 0,    mouth: 0,   smile: .05, energy: 1.0, lean: 0,    head: 0,    crouch: 0,    sh: 0 },
  happy:      { eye: .8,  brow: .2,  slope: 0,    mouth: .08, smile: .7,  energy: 1.3, lean: .03,  head: .03,  crouch: 0,    sh: .05 },
  laugh:      { eye: .15, brow: .3,  slope: 0,    mouth: .8,  smile: .9,  energy: 1.6, lean: -.05, head: -.1,  crouch: 0,    sh: .1 },
  smug:       { eye: .5,  brow: -.2, slope: .3,   mouth: 0,   smile: .5,  energy: .8,  lean: -.03, head: -.05, crouch: 0,    sh: 0 },
  curious:    { eye: 1,   brow: .6,  slope: 0,    mouth: .06, smile: .2,  energy: 1.1, lean: .06,  head: .08,  crouch: 0,    sh: 0 },
  thinking:   { eye: .75, brow: .3,  slope: -.2,  mouth: 0,   smile: -.1, energy: .8,  lean: .02,  head: .1,   crouch: 0,    sh: 0 },
  surprised:  { eye: 1,   brow: 1,   slope: 0,    mouth: .55, smile: 0,   energy: 1.3, lean: -.08, head: -.05, crouch: 0,    sh: .15 },
  shocked:    { eye: 1,   brow: 1,   slope: -.2,  mouth: .8,  smile: -.1, energy: 1.4, lean: -.14, head: -.08, crouch: .1,   sh: .2 },
  awe:        { eye: 1,   brow: .7,  slope: -.3,  mouth: .4,  smile: .1,  energy: .7,  lean: -.04, head: -.12, crouch: 0,    sh: 0 },
  fear:       { eye: 1,   brow: .8,  slope: -.7,  mouth: .35, smile: -.4, energy: 1.5, lean: -.1,  head: -.05, crouch: .2,   sh: .25 },
  panic:      { eye: 1,   brow: 1,   slope: -.9,  mouth: .9,  smile: -.5, energy: 2.0, lean: .1,   head: -.05, crouch: .25,  sh: .3 },
  sad:        { eye: .8, brow: -.2, slope: -1,   mouth: .05, smile: -.7, energy: .5,  lean: .1,   head: .1,   crouch: .08,  sh: -.05 }, // R5fix2 (butir 19): eye .55->.8 + head .2->.1 — mata setengah tiang + mulut O terbaca MENGUAP (f940); duka tenang butuh mata TERBUKA
  grief:      { eye: .6, brow: -.3, slope: -1,   mouth: .05, smile: -.9, energy: .4,  lean: .14,  head: .18,  crouch: .12,  sh: -.08 }, // R5fix2: eye .35->.6 + mouth .2->.05 + head .28->.18 — sama (mata terbuka, mulut tertutup)
  serious:    { eye: .8,  brow: -.2, slope: .4,   mouth: 0,   smile: -.1, energy: .8,  lean: .02,  head: 0,    crouch: 0,    sh: 0 },
  determined: { eye: .85, brow: -.4, slope: .8,   mouth: .06, smile: -.05, energy: 1.2, lean: .08, head: .02,  crouch: .05,  sh: 0 },
  angry:      { eye: .8,  brow: -.5, slope: 1,    mouth: .4,  smile: -.6, energy: 1.5, lean: .08,  head: .05,  crouch: 0,    sh: .1 },
  tired:      { eye: .35, brow: -.3, slope: -.3,  mouth: .1,  smile: -.2, energy: .45, lean: .08,  head: .18,  crouch: .05,  sh: -.05 },
};
// emosi yang boleh dipakai pada beat bernada tragis (tidak ada senyum/tawa/sinis)
const TRAGIC_SAFE = new Set(['neutral', 'serious', 'sad', 'grief', 'fear', 'panic', 'shocked', 'awe', 'determined', 'tired']);
const TRAGIC_MAX_SMILE = 0.15;

// ------------------------------------------------------------------ aksi (keyframe)
// pose parsial pada waktu t. Spring mengejar target => overshoot & settle otomatis.
// kind: 'deliberate' (wajib antisipasi+overshoot) | 'reflex' (onset cepat+overshoot) | 'loop'
const ACTIONS = {};
function defineAction(a) { ACTIONS[a.name] = a; return a; }
const K = (t, pose) => Object.assign({ t }, pose);

defineAction({ name: 'shock', kind: 'reflex', dur: 0.9, keys: [
  K(0.00, { lean: .03 }), K(0.06, { lean: -.2, crouch: .12, head: -.15, shL: .7, elL: 1.5, shR: .7, elR: 1.5, eye: 1, brow: 1, mouth: .8 }),
  K(0.40, { lean: -.1, crouch: .05, shL: .5, elL: 1.2, shR: .5, elR: 1.2 }), K(0.9, { lean: -.05, shL: .3, elL: .8, shR: .3, elR: .8 }) ] });
defineAction({ name: 'flinch', kind: 'reflex', dur: 0.7, keys: [
  K(0.00, {}), K(0.05, { crouch: .35, lean: -.18, head: -.2, shL: 1.0, elL: 1.9, shR: .9, elR: 1.8, eye: .85, brow: .5, mouth: .4 }),
  K(0.30, { crouch: .2, lean: -.08, shL: .7, elL: 1.5, shR: .7, elR: 1.5 }), K(0.7, { crouch: .05, lean: 0, shL: .3, elL: .6, shR: .3, elR: .6 }) ] });
defineAction({ name: 'coverHead', kind: 'reflex', dur: 1.4, keys: [
  K(0.00, {}), K(0.07, { crouch: .45, lean: .22, head: .3, shL: 2.6, elL: 2.2, shR: 2.5, elR: 2.2, eye: .9, brow: .3, mouth: .5 }),
  K(0.60, { crouch: .55, lean: .3, head: .35, shL: 2.7, elL: 2.3, shR: 2.6, elR: 2.3 }), K(1.4, { crouch: .5, lean: .26, head: .3 }) ] });
defineAction({ name: 'lookUp', kind: 'deliberate', dur: 1.5, keys: [
  K(0.00, {}), K(0.15, { lean: .1, head: .12, nod: .3 }),
  K(0.55, { lean: -.13, head: -.3, nod: -.9, shL: .5, elL: .5, shR: .5, elR: .5, eye: 1, brow: .9, mouth: .35 }), K(1.5, { lean: -.1, head: -.25, nod: -.8 }) ] });
defineAction({ name: 'point', kind: 'deliberate', dur: 1.4, keys: [
  K(0.00, {}), K(0.18, { lean: -.05, shR: .55, elR: 1.3, head: -.05 }),
  K(0.45, { lean: .1, shR: 1.5, elR: .05, head: .08, nod: -.15, turn: .3 }), K(0.9, { lean: .08, shR: 1.4, elR: .1 }), K(1.4, { lean: .04, shR: .2, elR: .3, turn: 0, nod: 0 }) ] });
defineAction({ name: 'wave', kind: 'deliberate', dur: 1.6, keys: [
  K(0.00, {}), K(0.12, { shR: -.15, elR: .1, lean: -.04 }), K(0.40, { shR: 2.7, elR: 1.0, lean: -.05 }),
  K(0.60, { elR: 1.9 }), K(0.80, { elR: .8 }), K(1.0, { elR: 1.9 }), K(1.6, { shR: .2, elR: .4, lean: .03 }) ] });
defineAction({ name: 'lift', kind: 'deliberate', dur: 1.6, events: [{ t: 0.55, ev: 'grab' }], keys: [
  K(0.00, {}), K(0.30, { crouch: .55, lean: .35, shL: .9, elL: .2, shR: .9, elR: .2, head: -.1 }),
  K(0.55, { crouch: .6, lean: .4, shL: 1.0, elL: .3, shR: 1.0, elR: .3 }),
  K(1.05, { crouch: .1, lean: -.12, shL: 1.5, elL: 1.6, shR: 1.5, elR: 1.6, head: .05 }), K(1.6, { crouch: 0, lean: -.05, shL: 1.2, elL: 1.7, shR: 1.2, elR: 1.7 }) ] });
defineAction({ name: 'throwObj', kind: 'deliberate', dur: 1.2, events: [{ t: 0.42, ev: 'release' }], keys: [
  K(0.00, {}), K(0.25, { lean: -.2, shR: 2.4, elR: 1.8, head: -.1, crouch: .12 }),
  K(0.42, { lean: .3, shR: 1.7, elR: .1, head: .1, crouch: .05 }), K(0.7, { lean: .2, shR: 1.0, elR: .2 }), K(1.2, { lean: .04, shR: .2, elR: .3 }) ] });
defineAction({ name: 'fall', kind: 'reflex', dur: 1.2, events: [{ t: 0.35, ev: 'impact' }], keys: [
  K(0.00, {}), K(0.08, { lean: -.2, shL: 1.8, elL: .5, shR: 1.8, elR: .5, eye: 1, brow: 1, mouth: .8 }),
  K(0.32, { bodyRot: 1.5, crouch: .5, shL: 2.2, elL: .3, shR: 2.2, elR: .3, head: -.2 }), K(0.5, { bodyRot: 1.45, crouch: .3, shL: 1.2 }), K(1.2, { bodyRot: 1.5, crouch: .3 }) ] });
defineAction({ name: 'getUp', kind: 'deliberate', dur: 1.6, keys: [
  K(0.00, { bodyRot: 1.5, crouch: .3 }), K(0.20, { bodyRot: 1.62, shL: .1, shR: .1, head: .25 }), K(0.30, { bodyRot: 1.5, shL: .5, shR: .5, head: .2 }),
  K(0.85, { bodyRot: .45, crouch: .55, lean: .35, shL: 1.0, elL: .2, shR: 1.0, elR: .2 }), K(1.3, { bodyRot: -.05, crouch: .1, lean: -.05, shL: .3, elL: .3, shR: .3, elR: .3 }), K(1.6, { bodyRot: 0, crouch: 0, lean: .03 }) ] });
defineAction({ name: 'think', kind: 'deliberate', dur: 1.8, keys: [
  K(0.00, {}), K(0.25, { lean: -.04, shR: .5, elR: 1.0, head: -.09 }),
  K(0.60, { lean: .03, shR: 1.2, elR: 2.4, head: .2, nod: -.25, turn: .3 }), K(1.8, { shR: 1.25, elR: 2.45, head: .22, turn: .35 }) ] });
defineAction({ name: 'celebrate', kind: 'deliberate', dur: 1.6, keys: [
  K(0.00, {}), K(0.20, { crouch: .45, lean: .1, shL: .3, elL: .5, shR: .3, elR: .5 }),
  K(0.40, { crouch: -.1, lean: -.12, shL: 3.0, elL: .2, shR: 3.0, elR: .2, head: -.12 }), K(0.8, { crouch: .1, shL: 2.6, shR: 2.6 }), K(1.6, { crouch: 0, lean: 0, shL: .4, elL: .4, shR: .4, elR: .4 }) ] });
defineAction({ name: 'slump', kind: 'deliberate', dur: 2.0, keys: [
  K(0.00, {}), K(0.25, { lean: -.05, head: -.1, shL: .25, shR: .25 }),
  K(0.90, { lean: .24, crouch: .18, head: .38, nod: .4, shL: -.05, elL: .05, shR: -.05, elR: .05 }), K(2.0, { lean: .2, crouch: .15, head: .34, nod: .35 }) ] });
defineAction({ name: 'nod', kind: 'deliberate', dur: 1.0, keys: [
  K(0.00, {}), K(0.10, { head: -.1, nod: -.2, lean: -.02 }), K(0.25, { head: .22, nod: .5, lean: .08 }), K(0.45, { head: -.02, nod: -.05, lean: .02 }), K(0.6, { head: .15, nod: .35, lean: .07 }), K(1.0, { head: 0, nod: 0, lean: .03 }) ] });
defineAction({ name: 'shakeHead', kind: 'deliberate', dur: 1.1, keys: [
  K(0.00, {}), K(0.10, { turn: .25, head: -.05, lean: -.03 }), K(0.25, { turn: -.9, head: .04, lean: .03 }), K(0.45, { turn: .9, lean: -.02 }), K(0.65, { turn: -.6, lean: .05 }), K(1.1, { turn: 0, head: 0, lean: .03 }) ] });
defineAction({ name: 'lookThrough', kind: 'deliberate', dur: 2.0, keys: [
  K(0.00, {}), K(0.25, { lean: -.05, shL: .9, elL: 1.4, shR: 1.1, elR: 1.6 }),
  K(0.65, { lean: .16, head: .12, shL: 1.5, elL: 1.0, shR: 1.6, elR: 1.3, eye: .85, brow: -.2 }), K(2.0, { lean: .15, head: .1, shL: 1.55, shR: 1.65 }) ] });
defineAction({ name: 'pour', kind: 'deliberate', dur: 2.0, events: [{ t: 0.7, ev: 'pour' }], keys: [
  K(0.00, {}), K(0.25, { lean: -.04, shL: 1.1, elL: 1.5, shR: 1.0, elR: 1.5 }),
  K(0.7, { lean: .12, shL: 1.5, elL: 1.1, shR: 1.4, elR: 1.0, head: .15 }), K(1.5, { lean: .14, shL: 1.55, shR: 1.5 }), K(2.0, { lean: .03, shL: .5, shR: .5 }) ] });
defineAction({ name: 'fireCannon', kind: 'deliberate', dur: 1.4, events: [{ t: 0.45, ev: 'fire' }], keys: [
  K(0.00, {}), K(0.30, { lean: .2, crouch: .15, shR: 1.3, elR: .4, head: .1 }),
  K(0.45, { lean: -.22, crouch: .1, shR: 1.0, elR: .8, head: -.25, eye: .2 }), K(0.8, { lean: -.05, crouch: .05 }), K(1.4, { lean: .03, shR: .2, elR: .3 }) ] });
defineAction({ name: 'stumble', kind: 'reflex', dur: 0.9, events: [{ t: 0.1, ev: 'step' }], keys: [
  K(0.00, {}), K(0.06, { lean: -.25, rx: -.12, shL: 1.9, elL: .4, shR: 1.6, elR: .4, eye: 1, brow: .9, mouth: .6 }),
  K(0.35, { lean: .22, rx: .1, shL: 1.2, shR: 1.0 }), K(0.9, { lean: .03, rx: 0, shL: .2, shR: .2 }) ] });
defineAction({ name: 'beckon', kind: 'deliberate', dur: 1.6, keys: [
  K(0.00, {}), K(0.12, { lean: -.04, shR: .5, elR: .2, head: -.06 }), K(0.30, { shR: 1.4, elR: 1.6, lean: .05, head: .09 }), K(0.55, { elR: .5 }), K(0.75, { elR: 1.6 }), K(1.6, { shR: .2, elR: .3 }) ] });

// aksi berulang: fungsi (t, c) -> pose target. Spring menghaluskan.
const LOOPS = {
  laugh:  (t) => ({ lean: -.1 + Math.sin(t * 17) * .05, head: -.15 + Math.sin(t * 17 + 1) * .08, mouth: .55 + .35 * Math.abs(Math.sin(t * 9)), eye: .12, smile: .9, shL: .5 + Math.sin(t * 17) * .08, shR: .5 + Math.sin(t * 17) * .08, elL: 1.2, elR: 1.2 }),
  shiver: (t) => ({ lean: .05, crouch: .12, shL: 1.0 + Math.sin(t * 40) * .05, elL: 2.0, shR: 1.0 + Math.sin(t * 40 + 1) * .05, elR: 2.0, head: Math.sin(t * 33) * .05 }),
  write:  (t) => ({ lean: .22, head: .3, nod: .3, shR: 1.0 + Math.sin(t * 7) * .1, elR: 1.1 + Math.sin(t * 9) * .15, shL: .8, elL: 1.2, eye: .6 }),
  row:    (t) => ({ lean: .1 * Math.sin(t * 3.2) + .05, shL: 1.2 + .5 * Math.sin(t * 3.2), elL: .5 + .6 * Math.cos(t * 3.2), shR: 1.2 + .5 * Math.sin(t * 3.2), elR: .5 + .6 * Math.cos(t * 3.2), head: -.05 }),
  dig:    (t) => { const p = (Math.sin(t * 4.2) + 1) / 2; return { lean: .1 + .35 * p, crouch: .15 + .3 * p, shL: 1.3 + 1.0 * (1 - p) + .3 * p, elL: .3, shR: 1.3 + 1.0 * (1 - p) + .3 * p, elR: .3, head: .12 }; },
  flail:  (t) => ({ lean: .1 + Math.sin(t * 11) * .1, crouch: .2, shL: 2.4 + Math.sin(t * 13) * .5, elL: .8 + Math.sin(t * 13 + 1) * .6, shR: 2.4 + Math.sin(t * 13 + 2) * .5, elR: .8 + Math.sin(t * 13 + 3) * .6, head: Math.sin(t * 9) * .15 }),
  clap:   (t) => ({ shL: 1.5, shR: 1.5, elL: 1.1 + Math.sin(t * 14) * .5, elR: 1.1 + Math.sin(t * 14) * .5, lean: -.05 + Math.sin(t * 14) * .02 }),
};

// ------------------------------------------------------------------ karakter
class Character {
  constructor(opts = {}) {
    this.name = opts.name || 'char';
    this.style = Object.assign({ body: '#e8b800', skin: '#e8a03c', hat: 'cap', hatColor: '#ffffff', hair: '#222', scale: 1 }, opts.style || {});
    this.x = opts.x || 0; this.facing = opts.facing || 1; this.seed = opts.seed || 1; this.r = rng(this.seed);
    this.s = {}; this.tg = {};
    for (const k in SPR) { this.s[k] = { x: REST[k] || 0, v: 0 }; this.tg[k] = REST[k] || 0; }
    this.t = 0; this.queue = []; this.act = null; this.loop = null; this.loopFrom = 0;
    this.emotion = 'neutral'; this.emoLog = [{ t: 0, e: 'neutral' }]; this.events = [];
    this.speed = 0; this.goal = null; this.maxSpeed = 0.9; this.gait = { ph: 0, mode: 'walk', duty: .58 };
    this.foot = [{ x: this.x + .06 * this.facing, lift: 0, sw: null, st: true }, { x: this.x - .06 * this.facing, lift: 0, sw: null, st: true }];
    this.words = []; this.mouthShape = 'closed'; this.mouthNext = 0; this.blinkAt = 1.5 + this.r() * 2; this.blinkT = -1;
    this.shiftAt = 1.0 + this.r(); this.shiftT = { cur: 0, tgt: 0 }; this.lookAt = null; this.dartAt = 0.5; this.dart = { x: 0, y: 0 };
    this.noIdle = !!opts.noIdle; this._idle = false; this.tremor = 0; this.flipAt = null; this.holdEnd = 0; this.faceFromAction = 0;
    this.setEmotion('neutral', 1, true);
  }
  // ---- API penjadwalan
  emote(emotion, o = {}) { this.queue.push({ at: o.at || 0, type: 'emote', emotion, intensity: o.intensity == null ? 1 : o.intensity }); this._sort(); return this; }
  play(name, o = {}) { if (!ACTIONS[name] && !LOOPS[name]) throw new Error('aksi tidak ada: ' + name); this.queue.push({ at: o.at || 0, type: 'play', name, o }); this._sort(); return this; }
  say(words, o = {}) { this.queue.push({ at: o.at || 0, type: 'say', words }); this._sort(); return this; } // words: [{w,t0,t1,emph}] relatif at
  walkTo(x, o = {}) { this.queue.push({ at: o.at || 0, type: 'walk', x, speed: o.speed || 0.9, mode: o.mode || 'walk' }); this._sort(); return this; }
  turnTo(dir, o = {}) { this.queue.push({ at: o.at || 0, type: 'turn', dir }); this._sort(); return this; }
  lookTo(p, o = {}) { this.queue.push({ at: o.at || 0, type: 'look', p }); this._sort(); return this; } // p {x,y} dunia atau null
  stop(o = {}) { this.queue.push({ at: o.at || 0, type: 'stop' }); this._sort(); return this; }
  _sort() { this.queue.sort((a, b) => a.at - b.at); }

  setEmotion(name, intensity = 1, instant = false) {
    const e = EMOTIONS[name]; if (!e) throw new Error('emosi tidak ada: ' + name);
    this.emotion = name; this.emoLog.push({ t: this.t, e: name });
    this.emoTarget = { eye: lerp(.85, e.eye, intensity), brow: e.brow * intensity, slope: e.slope * intensity, mouth: e.mouth * intensity, smile: lerp(.05, e.smile, intensity) };
    if (name !== 'neutral' || true) { this.tg.bLean = e.lean * intensity; this.tg.bHead = e.head * intensity; this.tg.bCrouch = e.crouch * intensity; this.tg.bSh = e.sh * intensity; }
    this.energy = e.energy;
    if (!this.faceFromAction || instant) for (const k of ['eye', 'brow', 'slope', 'mouth', 'smile']) { this.tg[k] = this.emoTarget[k]; if (instant) this.s[k].x = this.tg[k]; }
  }

  _startAction(name, o) {
    const sc = o.speed || 1;
    // R5fix1: aksi yang diinterupsi beat berikut TIDAK PERNAH menjalankan
    // reset-wajah di akhir _runAction (lt >= dur) — wajah aksi itu (mis.
    // eye .35 lookThrough) terkunci selamanya dan menular ke semua aksi
    // berikut (S3/S4 "ngantuk" di f220/f257/f390/f392). Reset dulu saat
    // aksi baru dimulai, sama seperti akhir alami.
    if (this.faceFromAction) { this.faceFromAction = 0; this.setEmotion(this.emotion, 1); }
    if (LOOPS[name]) { this.loop = name; this.loopFrom = this.t; this.act = null; return; }
    this.loop = null;
    const a = ACTIONS[name];
    this.act = { a, t0: this.t, sc, ki: 0, ei: 0, dir: o.dir || 1, mirror: o.mirror ? -1 : 1, intensity: o.intensity == null ? 1 : o.intensity };
  }
  _runAction(dt) {
    const A = this.act; if (!A) return;
    const lt = (this.t - A.t0) * A.sc, a = A.a;
    while (A.ki < a.keys.length && a.keys[A.ki].t <= lt) {
      const k = a.keys[A.ki++]; const m = A.intensity;
      for (const c in k) {
        if (c === 't') continue;
        if (FACE.includes(c)) { this.tg[c] = k[c]; this.faceFromAction = 1; }
        else this.tg[c] = (c === 'bodyRot' || c === 'crouch' ? k[c] : k[c]) * (c === 'turn' || c === 'rx' ? 1 : 1);
      }
    }
    while (a.events && A.ei < a.events.length && a.events[A.ei].t <= lt) { this.events.push({ t: this.t, ev: a.events[A.ei].ev, who: this.name, x: this.x }); A.ei++; }
    if (lt >= a.dur) { this.act = null; this._restBody(a); if (this.faceFromAction) { this.faceFromAction = 0; this.setEmotion(this.emotion, 1); } }
  }
  _restBody(a) { // setelah aksi: kembali ke rest kecuali aksi menahan (tahan = hold)
    if (a.hold) return;
    for (const c of BODY) this.tg[c] = REST[c];
  }

  // ---- langkah
  _footRest(i) { return this.x + this.s.rx.x * this.facing + (i === 0 ? .07 : -.07) * this.facing; }
  _startSwing(i, to, dur, arc) { const f = this.foot[i]; f.sw = { t0: this.t, dur, from: f.x, to, arc }; f.st = false; }
  _updateFeet(dt) {
    const f = this.facing, g = this.gait;
    const walking = this.speed > 0.06;
    if (walking) {
      const s = g.mode === 'run' ? lerp(.22, .4, clamp(this.speed / 2.2, 0, 1)) : lerp(.2, .36, clamp(this.speed / 1.4, 0, 1));
      const cyc = 2 * s / this.speed; g.ph += dt / cyc; g.s = s; g.cyc = cyc;
      for (let i = 0; i < 2; i++) {
        const p = ((g.ph + i * .5) % 1 + 1) % 1, fo = this.foot[i];
        if (fo.sw == null && fo.st && p >= g.duty) {
          const dur = Math.min((1 - g.duty) * cyc, g.mode === 'run' ? .3 : .5);
          this._startSwing(i, this.x + f * (this.speed * dur + s * .5), dur, g.mode === 'run' ? .13 : .06); fo.sw.dyn = true;
        }
      }
    } else {
      for (let i = 0; i < 2; i++) { // jangan bagi langkah saat berjalan; recenter bila terlalu jauh
        const fo = this.foot[i], oth = this.foot[1 - i];
        if (fo.sw == null && oth.sw == null && Math.abs(fo.x - this._footRest(i)) > .13) this._startSwing(i, this._footRest(i), .18, .05);
      }
      this.gait.ph = 0;
    }
    for (const fo of this.foot) {
      if (fo.sw) {
        const u = clamp((this.t - fo.sw.t0) / fo.sw.dur, 0, 1);
        if (fo.sw.dyn && walking) fo.sw.to = this.x + f * (this.speed * (1 - u) * fo.sw.dur + (g.s || .3) * .5);
        fo.x = lerp(fo.sw.from, fo.sw.to + (walking ? 0 : 0), ease(u)); fo.lift = fo.sw.arc * Math.sin(Math.PI * u);
        if (u >= 1) { fo.sw = null; fo.st = true; fo.lift = 0; }
      }
    }
  }

  update(dt) {
    const sub = 4, h = dt / sub;
    // jadwal
    while (this.queue.length && this.queue[0].at <= this.t + 1e-9) {
      const q = this.queue.shift();
      if (q.type === 'emote') this.setEmotion(q.emotion, q.intensity);
      else if (q.type === 'play') this._startAction(q.name, q.o);
      else if (q.type === 'say') this.words = q.words.map(w => Object.assign({}, w, { t0: w.t0 + this.t, t1: w.t1 + this.t }));
      else if (q.type === 'walk') { this.goal = q.x; this.maxSpeed = q.speed; this.gait.mode = q.mode; this.gait.duty = q.mode === 'run' ? .38 : .58; this.loop = null; if (Math.sign(q.x - this.x) !== this.facing && Math.abs(q.x - this.x) > .05) this._flip(Math.sign(q.x - this.x)); }
      else if (q.type === 'turn') this._flip(q.dir);
      else if (q.type === 'look') this.lookAt = q.p;
      else if (q.type === 'stop') { this.goal = null; this.loop = null; this.act = null; this._restBody({}); }
    }
    if (this.flipAt != null && this.t >= this.flipAt) { this.facing *= -1; this.flipAt = null; this.tg.turn = 0; }
    this._runAction(dt);
    // jalan
    if (this.goal != null && !this.flipAt) {
      const d = this.goal - this.x, dist = Math.abs(d);
      const want = Math.min(this.maxSpeed, 2.6 * dist);
      this.speed += (want - this.speed) * Math.min(1, dt * 6);
      this.x += Math.sign(d) * this.speed * dt * (Math.sign(d) === this.facing ? 1 : 0);
      if (dist < .02) { this.goal = null; this.speed = 0; }
    } else this.speed += (0 - this.speed) * Math.min(1, dt * 10);
    this._updateFeet(dt);
    // target gerak jalan / loop
    const E = this.energy;
    if (this.speed > .06) {
      const g = this.gait, run = g.mode === 'run', ph = g.ph * 2 * Math.PI, A = run ? 1.0 : .5;
      if (!this.act) {
        this.tg.shL = .08 + A * Math.sin(ph) * clamp(this.speed / .9, .4, 1.6); this.tg.shR = .08 - A * Math.sin(ph) * clamp(this.speed / .9, .4, 1.6);
        this.tg.elL = run ? 1.5 : .4; this.tg.elR = run ? 1.5 : .4;
        this.tg.lean = run ? .22 : .08 + .03 * Math.sin(ph * 2); this.tg.head = -.02 + .03 * Math.sin(ph * 2);
      }
    } else if (this.loop) {
      const p = LOOPS[this.loop](this.t - this.loopFrom, this);
      for (const c in p) this.tg[c] = p[c];
    }
    // lapisan hidup (di-target agar spring ikut) -- aktif saat tidak ada aksi/loop
    const idle = !this.noIdle && !this.act && !this.loop && this.speed <= .06; this._idle = idle;
    if (idle) {
      if (this.t >= this.shiftAt) { this.shiftT.tgt = (this.r() - .5) * .09 * E; this.tg.head = (this.r() - .5) * .16 * E; this.tg.turn = (this.r() - .5) * .5; this.tg.shL = REST.shL + (this.r() - .3) * .25 * E; this.tg.shR = REST.shR + (this.r() - .3) * .25 * E; this.tg.elL = REST.elL + (this.r() - .3) * .3 * E; this.tg.elR = REST.elR + (this.r() - .3) * .3 * E; this.shiftAt = this.t + 0.6 + this.r() * 0.9 / Math.max(.5, E); }
      this.tg.lean = REST.lean + this.shiftT.tgt * .6; this.tg.rx = this.shiftT.tgt;
    }
    // integrasi spring
    for (let n = 0; n < sub; n++) for (const k in SPR) {
      const [kk, z] = SPR[k], c = 2 * z * Math.sqrt(kk), st = this.s[k];
      let tgt = this.tg[k];
      if (k === 'head') tgt += this.s.lean.x * .35; if (k === 'chest') tgt += this.s.lean.x * .25;
      const a = kk * (tgt - st.x) - c * st.v; st.v += a * h; st.x += st.v * h;
    }
    this.t += dt;
  }
  _flip(dir) { if (dir === this.facing) return; this.tg.turn = dir * this.facing * -1 * 0.9; this.flipAt = this.t + 0.14; }

  // ---- pose akhir (lapisan aditif: napas, kedip, mulut, mata, tremor)
  pose() {
    const S = this.s, t = this.t, E = this.energy || 1, o = {};
    for (const k of BODY.concat(FACE)) o[k] = S[k].x;
    o.sq = S.sq.x + Math.sin(t * 2 * Math.PI * .28 * E) * .012;       // napas
    o.lean += S.bLean.x + Math.sin(t * 1.3) * .006 * E; o.head += S.bHead.x; o.crouch += S.bCrouch.x;
    o.shL += S.bSh.x; o.shR += S.bSh.x;
    if (this._idle) { // gerak hidup kontinu: tidak pernah nol
      o.head += Math.sin(t * 1.6) * .035 * E; o.shR += Math.sin(t * 1.1 + 1) * .07 * E; o.shL += Math.sin(t * .9) * .07 * E;
      o.elL += Math.sin(t * 1.3 + 2) * .09 * E; o.elR += Math.sin(t * 1.0 + 4) * .09 * E; o.lean += Math.sin(t * .8) * .014 * E;
    }
    // kedip
    if (t >= this.blinkAt && this.blinkT < 0) { this.blinkT = t; this.blinkAt = t + 2 + this.r() * 2; }
    let bl = 1; if (this.blinkT >= 0) { const u = (t - this.blinkT) / .14; if (u >= 1) this.blinkT = -1; else bl = Math.abs(2 * u - 1) * .9 + .1; }
    o.eye = clamp(o.eye, 0, 1) * bl;
    // arah pandang
    if (t >= this.dartAt) { this.dart = { x: (this.r() - .5) * .8, y: (this.r() - .5) * .5 }; this.dartAt = t + .5 + this.r() * 1.5; }
    if (this.lookAt) { const dx = (this.lookAt.x - this.x) * this.facing, dy = this.lookAt.y - 1.0; o.px = clamp(dx * .6, -1, 1); o.py = clamp(dy * .6, -1, 1); o.turn += clamp(dx * .15, -.5, .5); }
    else { o.px += this.dart.x * .6; o.py += this.dart.y * .6; }
    // mulut mengikuti kata
    let shape = 'closed', mo = o.mouth, brow = o.brow;
    const w = this.words.find(w => t >= w.t0 && t <= w.t1);
    if (w) {
      const u = (t - w.t0) / Math.max(.05, w.t1 - w.t0), syl = Math.max(1, Math.round((w.w || 'aa').length / 3));
      const env = Math.abs(Math.sin(u * Math.PI * syl));
      if (t >= this.mouthNext) { const sh = ['A', 'O', 'E', 'A', 'O']; this.mouthShape = sh[Math.floor(this.r() * sh.length)]; this.mouthNext = t + .08 + this.r() * .06; }
      shape = env > .25 ? this.mouthShape : 'closed'; mo = Math.max(mo, env * (w.emph ? 1 : .75));
      if (w.emph) { brow = clamp(brow + .4, -1, 1); o.nod -= .15 * env; }
    } else { shape = mo > .3 ? 'A' : (o.smile > .5 ? 'smile' : 'closed'); }
    o.mouth = mo; o.brow = brow; o.shape = shape;
    return o;
  }

  // ---- kinematika
  frame() {
    const p = this.pose(), f = this.facing, D = DIM, sc = this.style.scale, X = (this.x + p.rx * f);
    const dir = a => [Math.sin(a) * f, Math.cos(a)];
    // kaki: pelvis dibatasi jangkauan IK
    const legL = D.thigh + D.shin, hipH0 = D.hipH - p.crouch * .17 - Math.abs(p.sq) * 0;
    let py = hipH0;
    for (const fo of this.foot) { const dx = fo.x - X; const maxY = Math.sqrt(Math.max(0.0001, (legL * .985) ** 2 - dx * dx)) + fo.lift; py = Math.min(py, maxY); }
    const pel = [X, py];
    const leg = i => {
      const fo = this.foot[i], fx = fo.x, fy = fo.lift, dx = fx - pel[0], dy = fy - pel[1];
      const d = clamp(Math.hypot(dx, dy), .05, legL * .995), ph = Math.atan2(dy, dx);
      const A = Math.acos(clamp((D.thigh ** 2 + d ** 2 - D.shin ** 2) / (2 * D.thigh * d), -1, 1));
      const knee = [pel[0] + D.thigh * Math.cos(ph + f * A), pel[1] + D.thigh * Math.sin(ph + f * A)];
      return { knee, foot: [fx, fy] };
    };
    const L0 = leg(0), L1 = leg(1);
    const la = p.lean, ca = p.lean + p.chest;
    const tl = D.torso * (1 + p.sq * .6), mid = [pel[0] + Math.sin(la) * f * tl * .5, pel[1] + Math.cos(la) * tl * .5];
    const chest = [mid[0] + Math.sin(ca) * f * tl * .5, mid[1] + Math.cos(ca) * tl * .5];
    const ha = ca + p.head, neck = [chest[0] + Math.sin(ca) * f * D.neck, chest[1] + Math.cos(ca) * D.neck];
    const head = [neck[0] + Math.sin(ha) * f * D.head, neck[1] + Math.cos(ha) * D.head + 0];
    const arm = (sh, el, off) => {
      const sp = [chest[0] - Math.cos(ca) * f * off * .0, chest[1] - .03], a1 = sh + ca * .5, a2 = a1 + el;
      const e = [sp[0] + Math.sin(a1) * f * D.upper, sp[1] - Math.cos(a1) * D.upper];
      const hnd = [e[0] + Math.sin(a2) * f * D.fore, e[1] - Math.cos(a2) * D.fore];
      return { sh: sp, elbow: e, hand: hnd };
    };
    const aL = arm(p.shL, p.elL, 0), aR = arm(p.shR, p.elR, 0);
    const fr = { t: this.t, name: this.name, x: this.x, facing: f, emotion: this.emotion, face: { eye: p.eye, brow: p.brow, slope: p.slope, mouth: p.mouth, smile: p.smile, px: p.px, py: p.py, shape: p.shape, turn: p.turn, nod: p.nod },
      pel, mid, chest, neck, head, headRot: ha, legs: [L0, L1], arms: [aL, aR], feet: this.foot.map(q => ({ x: q.x, lift: q.lift, st: q.sw == null })),
      ang: { lean: p.lean, chest: p.chest, head: p.head, nod: p.nod, turn: p.turn, shL: p.shL, elL: p.elL, shR: p.shR, elR: p.elR, crouch: p.crouch, rx: p.rx, bodyRot: p.bodyRot },
      act: this.act ? this.act.a.name : (this.loop || (this.speed > .06 ? this.gait.mode : 'idle')), speed: this.speed, scale: sc };
    if (Math.abs(p.bodyRot) > 1e-3) { // putar semua titik pada pivot kaki
      const piv = [X, 0], c = Math.cos(-p.bodyRot * f), s = Math.sin(-p.bodyRot * f);
      const R = q => { const dx = q[0] - piv[0], dy = q[1] - piv[1]; return [piv[0] + dx * c - dy * s, piv[1] + dx * s + dy * c]; };
      for (const k of ['pel', 'mid', 'chest', 'neck', 'head']) fr[k] = R(fr[k]);
      for (const l of fr.legs) { l.knee = R(l.knee); l.foot = R(l.foot); }
      for (const a of fr.arms) { a.sh = R(a.sh); a.elbow = R(a.elbow); a.hand = R(a.hand); }
      fr.headRot += -p.bodyRot * f;
      let mn = Infinity; for (const q of [fr.head[1] - D.head, fr.pel[1], fr.chest[1], ...fr.legs.map(l => l.foot[1]), ...fr.arms.map(a => a.hand[1])]) mn = Math.min(mn, q);
      const lift = -mn + .02; for (const k of ['pel', 'mid', 'chest', 'neck', 'head']) fr[k][1] += lift;
      for (const l of fr.legs) { l.knee[1] += lift; l.foot[1] += lift; } for (const a of fr.arms) { a.sh[1] += lift; a.elbow[1] += lift; a.hand[1] += lift; }
    }
    return fr;
  }
}

function simulate(ch, dur, fps = 30) { const fr = []; const dt = 1 / fps; for (let i = 0; i < Math.round(dur * fps); i++) { ch.update(dt); fr.push(ch.frame()); } return fr; }

// ------------------------------------------------------------------ reaksi terhadap kejadian
// ev: {t, type:'debris'|'explosion'|'ashfall'|'surge'|'quake'|'wave'|'impact', dir:+1|-1, tone}
const REACTIONS = {
  debris:    ev => [['flinch', 'fear'], ['coverHead', 'fear']],
  impact:    ev => [['flinch', 'shocked'], ['coverHead', 'fear']],
  explosion: ev => [['shock', 'shocked'], ['coverHead', 'panic']],
  ashfall:   ev => [['lookUp', 'awe'], ['coverHead', 'fear']],
  quake:     ev => [['stumble', 'fear'], ['shiver', 'fear']],
  surge:     ev => [['shock', 'panic'], ['RUN', 'panic']],
  wave:      ev => [['shock', 'panic'], ['RUN', 'panic']],
};
function reactTo(ch, ev, o = {}) {
  const spec = REACTIONS[ev.type]; if (!spec) throw new Error('kejadian tak dikenal: ' + ev.type);
  const delay = (o.delay != null ? o.delay : .08 + ch.r() * .22), t0 = ev.t + delay, steps = spec(ev);
  let t = t0;
  for (const [act, emo] of steps) {
    ch.emote(emo, { at: t });
    if (act === 'RUN') { const away = ch.x + (-ev.dir) * (o.runDist || 4); ch.walkTo(away, { at: t + .1, speed: 2.2 + ch.r() * .5, mode: 'run' }); }
    else { ch.play(act, { at: t, speed: 1 }); t += (ACTIONS[act] ? ACTIONS[act].dur : 1) * .6; }
  }
  return t0;
}

// ------------------------------------------------------------------ linter beat
function lintBeats(beats) {
  const errs = [], warns = [];
  beats.forEach((b, i) => {
    const id = `beat ${i}`;
    if (!b.emotion) errs.push(`${id}: emosi kosong`); else if (!EMOTIONS[b.emotion]) errs.push(`${id}: emosi '${b.emotion}' tak dikenal`);
    if (!b.action) errs.push(`${id}: aksi kosong`); else if (!ACTIONS[b.action] && !LOOPS[b.action] && !['walk', 'run', 'idle'].includes(b.action)) errs.push(`${id}: aksi '${b.action}' tak ada di pustaka (aset hilang)`);
    if (b.tone === 'tragic' && !TRAGIC_SAFE.has(b.emotion)) errs.push(`${id}: nada tragis tapi emosi '${b.emotion}' (senyum/tawa/sinis dilarang)`);
    if (b.event && !REACTIONS[b.event]) warns.push(`${id}: kejadian '${b.event}' belum punya reaksi standar`);
    if (b.event && !['flinch', 'shock', 'coverHead', 'lookUp', 'stumble', 'fall', 'run', 'shiver', 'cowerCover'].includes(b.action)) errs.push(`${id}: ada kejadian '${b.event}' tapi karakter tidak bereaksi (aksi=${b.action})`);
    if (i > 0 && beats[i - 1].emotion !== b.emotion && (b.t - beats[i - 1].t) < .5) warns.push(`${id}: emosi berganti < 0,5 dtk`);
    if (b.visible === false && b.tone === 'tragic' && (b.dur || 0) > 2) errs.push(`${id}: beat emosional > 2 dtk tanpa karakter`);
    // R5fix4 (S14 f1318 GAGAL): loop yang diikuti aksi deliberate MATI dan
    // tidak kembali — play() deliberate -> this.loop = null (character_kit.js
    // _startAction), jadi efek loop (mis. fo.touch brushDust) hilang dari
    // frame itu sampai shot berakhir. Peringatan bila tidak ada loop pengganti
    // sesudahnya (S14: nod t=1.2 membunuh brushDust -> sikat melayang f1318).
    if (i > 0 && LOOPS[beats[i - 1].action] && ACTIONS[b.action] && !beats.slice(i + 1).some(x => LOOPS[x.action]))
      warns.push(`${id}: loop '${beats[i - 1].action}' dibunuh aksi deliberate '${b.action}' t=${b.t} tanpa loop pengganti — efek loop (mis. touch) hilang sampai akhir shot`);
  });
  return { ok: errs.length === 0, errors: errs, warnings: warns };
}

// ------------------------------------------------------------------ analyzer
const MAINJ = ['lean', 'chest', 'head', 'nod', 'turn', 'shL', 'elL', 'shR', 'elR', 'crouch', 'rx'];
function analyze(frames, o = {}) {
  const fps = o.fps || 30, win = Math.round(fps * 1.0), r = { ok: true, errors: [], warnings: [] };
  const n = frames.length; let maxDead = 0, run = 0;
  const wr = (i) => { let s = 0; for (const j of MAINJ) { let mn = 1e9, mx = -1e9; for (let k = i; k < Math.min(n, i + win); k++) { const v = frames[k].ang[j]; mn = Math.min(mn, v); mx = Math.max(mx, v); } s += mx - mn; } return s; };
  for (let i = 0; i + win <= n; i++) { if (wr(i) < (o.deadThresh || .2)) { run++; maxDead = Math.max(maxDead, run); } else run = 0; }
  r.maxDeadSec = (maxDead + (maxDead ? win - 1 : 0)) / fps;
  const rg = j => { let mn = 1e9, mx = -1e9; for (const f of frames) { mn = Math.min(mn, f.ang[j]); mx = Math.max(mx, f.ang[j]); } return mx - mn; };
  r.armRange = Math.max(rg('shL'), rg('shR'), rg('elL'), rg('elR')); r.headRange = rg('head') + rg('turn') * .2; r.torsoRange = rg('lean') + rg('crouch');
  // kaki
  let slide = 0, stN = 0, over = 0;
  for (let i = 1; i < n; i++) for (let k = 0; k < 2; k++) { const a = frames[i - 1].feet[k], b = frames[i].feet[k]; if (a.st && b.st && Math.abs(frames[i].ang.bodyRot) < .01) { stN++; slide += Math.abs(b.x - a.x) * fps; } }
  r.footSlide = stN ? slide / stN : 0;
  for (const f of frames) for (const l of f.legs) { const d = Math.hypot(l.foot[0] - f.pel[0], l.foot[1] - f.pel[1]); if (d > (DIM.thigh + DIM.shin) * .995) over++; }
  r.footOverreach = over;
  // wajah
  let blinks = 0, prev = 1; for (const f of frames) { if (f.face.eye < .3 && prev >= .3) blinks++; prev = f.face.eye; } r.blinks = blinks;
  const shapes = new Set(frames.filter(f => f.face.mouth > .2).map(f => f.face.shape)); r.mouthShapes = shapes.size;
  let nan = 0; for (const f of frames) for (const j in f.ang) if (!isFinite(f.ang[j])) nan++; r.nan = nan;
  if (o.tragic) { const bad = frames.filter(f => f.face.smile > TRAGIC_MAX_SMILE).length; r.smileInTragicFrames = bad; if (bad) r.errors.push(`senyum pada beat tragis di ${bad} frame`); }
  if (nan) r.errors.push('NaN pada sendi');
  if (r.maxDeadSec > (o.maxDead || 1.0)) r.errors.push(`pose mati ${r.maxDeadSec.toFixed(2)} dtk > ${(o.maxDead || 1.0)}`);
  if (r.footOverreach) r.errors.push(`kaki di luar jangkauan IK di ${r.footOverreach} frame`);
  if (o.expectWalk && r.footSlide > .05) r.errors.push(`kaki meluncur ${r.footSlide.toFixed(3)} m/dtk`);
  if (o.speaking && r.mouthShapes < 3) r.errors.push(`bentuk mulut saat bicara hanya ${r.mouthShapes}`);
  if (o.minArm && r.armRange < o.minArm) r.errors.push(`lengan nyaris tak bergerak (${r.armRange.toFixed(2)} rad)`);
  r.ok = r.errors.length === 0; return r;
}

// ------------------------------------------------------------------ linter aksi (untuk aksi buatan agent)
function traceAction(name, o = {}) {
  const c = new Character({ seed: 7, noIdle: true }); c.play(name, o); const d = (ACTIONS[name] ? ACTIONS[name].dur : 3) / (o.speed || 1) + 1.6;
  const fr = []; for (let i = 0; i < Math.round(d * 120); i++) { c.update(1 / 120); const p = c.pose(); fr.push({ t: c.t, p }); } return { fr, dur: d };
}
function lintAction(name) {
  const errs = [], warns = [], a = ACTIONS[name], L = LOOPS[name];
  if (!a && !L) return { ok: false, errors: ['aksi tak terdaftar'], warnings: [] };
  if (L) { // loop: cek amplitudo & periodik
    const c = new Character({ seed: 3, noIdle: true }); c.play(name); const fr = simulate(c, 4); let amp = 0;
    for (const j of ['shL', 'shR', 'elL', 'elR', 'lean', 'head', 'crouch', 'mouth']) { let mn = 9, mx = -9; for (const f of fr) { const v = j === 'mouth' ? f.face.mouth : f.ang[j]; mn = Math.min(mn, v); mx = Math.max(mx, v); } amp = Math.max(amp, mx - mn); }
    if (amp < .15) errs.push(`amplitudo loop terlalu kecil (${amp.toFixed(2)})`);
    return { ok: !errs.length, errors: errs, warnings: warns };
  }
  const { fr, dur } = traceAction(name);
  const keys = a.keys, chans = new Set(); keys.forEach(k => { for (const c in k) if (c !== 't' && BODY.includes(c)) chans.add(c); });
  const grp = { arm: ['shL', 'elL', 'shR', 'elR'], torso: ['lean', 'chest', 'crouch', 'bodyRot', 'rx'], head: ['head', 'nod', 'turn'] };
  const used = Object.keys(grp).filter(g => grp[g].some(c => chans.has(c)));
  if (used.length < 2) warns.push(`hanya ${used.join(',') || 'tak ada'} yang bergerak: gerak terisolasi, tambah badan/kepala`);
  // channel utama
  let best = null, bestR = 0;
  for (const c of chans) { const v = keys.filter(k => k[c] != null).map(k => k[c]); const base = REST[c]; const mx = Math.max(...v, base), mn = Math.min(...v, base); const rr = mx - mn; if (rr > bestR) { bestR = rr; best = c; } }
  if (!best) errs.push('tidak ada sendi yang bergerak');
  else {
    const start = fr[0].p[best], vals = keys.filter(k => k[best] != null).map(k => k[best]);
    const peak = vals.reduce((m, v) => Math.abs(v - REST[best]) > Math.abs(m - REST[best]) ? v : m, REST[best]), s = Math.sign(peak - REST[best]) || 1;
    const tpeakKey = keys.find(k => k[best] === peak).t;
    if (a.kind === 'deliberate') {
      // antisipasi: dalam 40% awal ada sendi yang bergerak BERLAWANAN arah dengan fase utama (40-80%)
      const base = {}, first = keys.find(k => k.t === 0) || {}; for (const c of BODY) base[c] = first[c] != null ? first[c] : REST[c];
      let anti = false;
      for (const c of ['lean', 'crouch', 'chest', 'head', 'shL', 'shR', 'elL', 'elR', 'nod', 'turn', 'rx', 'bodyRot']) {
        const seq = keys.filter(k => k.t > 0 && k[c] != null).map(k => ({ t: k.t, d: k[c] - base[c] }));
        if (seq.length < 2) continue;
        const d1 = seq[0]; if (d1.t > .4 * a.dur || Math.abs(d1.d) < .05) continue;
        const main = seq.slice(1).reduce((m, q) => Math.abs(q.d) > Math.abs(m) ? q.d : m, 0);
        if (Math.abs(main) >= .05 && d1.d * main < 0) { anti = true; break; }
      }
      if (!anti) errs.push(`tanpa antisipasi: tidak ada sendi yang bergerak berlawanan pada 40% awal. Tambah key wind-up (mis. lean/crouch/lengan ke arah sebaliknya >= 0.05 rad).`);
    } else if (a.kind === 'reflex') {
      const t1 = keys.filter(k => k.t > 0)[0].t; if (t1 > .13) errs.push(`refleks terlalu lambat: key pertama pada ${t1}s (maks 0.13s)`);
    }
    // overshoot terhadap target puncak
    let ov = 0; for (const f of fr) ov = Math.max(ov, s * (f.p[best] - peak)); if (ov < .02 * Math.max(.3, bestR)) warns.push(`overshoot kecil pada '${best}' (${ov.toFixed(3)}); kurangi redaman atau perbesar selisih key`);
  }
  // dead window dalam aksi
  const win = 60, nA = Math.round(a.dur * 120); let maxDead = 0, run = 0; for (let i = 0; i + win < nA; i += 2) { let s = 0; for (const j of MAINJ) { let mn = 9, mx = -9; for (let k = i; k < i + win; k++) { const v = fr[k].p[j]; mn = Math.min(mn, v); mx = Math.max(mx, v); } s += mx - mn; } if (s < .1) { run += 2; maxDead = Math.max(maxDead, run); } else run = 0; }
  if (maxDead / 120 > .6 && !a.hold) warns.push(`ada jeda hampir diam ${(maxDead / 120 + .5).toFixed(1)} dtk di dalam aksi`);
  // settle
  const last = fr.slice(-24); let rngS = 0; for (const j of MAINJ) { let mn = 9, mx = -9; for (const f of last) { mn = Math.min(mn, f.p[j]); mx = Math.max(mx, f.p[j]); } rngS += mx - mn; } if (rngS > .08) errs.push(`belum mengendap di akhir (${rngS.toFixed(2)} rad bergerak di 0,2 dtk terakhir)`);
  if (fr.some(f => MAINJ.some(j => !isFinite(f.p[j])))) errs.push('NaN');
  if (!keys.some(k => FACE.some(c => k[c] != null)) && a.kind === 'reflex') warns.push('refleks tanpa perubahan wajah');
  return { ok: errs.length === 0, errors: errs, warnings: warns };
}

// ------------------------------------------------------------------ renderer SVG (pratinjau)
function svgChar(fr, T) { // T: {sx, ox, oy} dunia -> layar
  const P = q => [(q[0] - T.cx) * T.s + T.ox, T.oy - q[1] * T.s], st = fr.scale || 1;
  const S = (fr.style) || {}; const col = T.body || '#e8b800', skin = T.skin || '#e8a03c', hatc = T.hat || '#fff';
  const line = (a, b, w, c) => `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${c}" stroke-width="${(w * T.s).toFixed(1)}" stroke-linecap="round"/>`;
  let o = '';
  const gx = P([fr.x, 0]); o += `<ellipse cx="${gx[0].toFixed(1)}" cy="${gx[1].toFixed(1)}" rx="${(.22 * T.s).toFixed(1)}" ry="${(.05 * T.s).toFixed(1)}" fill="#000" opacity=".25"/>`;
  const pel = P(fr.pel), ch = P(fr.chest), hd = P(fr.head);
  for (const l of fr.legs) { const k = P(l.knee), f = P(l.foot); o += line(pel, k, .035, '#111') + line(k, f, .035, '#111') + line(f, [f[0] + fr.facing * .07 * T.s, f[1]], .04, '#111'); }
  o += line(pel, ch, .14, '#111') + line(pel, ch, .115, col);
  for (const a of fr.arms) { const s = P(a.sh), e = P(a.elbow), h = P(a.hand); o += line(s, e, .035, '#111') + line(e, h, .035, '#111') + `<circle cx="${h[0].toFixed(1)}" cy="${h[1].toFixed(1)}" r="${(.032 * T.s).toFixed(1)}" fill="${skin}" stroke="#111" stroke-width="${(.012 * T.s).toFixed(1)}"/>`; }
  // kepala
  const R = DIM.head * T.s, rot = -fr.headRot * fr.facing * 180 / Math.PI, f = fr.facing, fc = fr.face;
  const fx = (fc.turn * .05 + fc.px * .01) * f, fy = fc.nod * .035;
  o += `<g transform="translate(${hd[0].toFixed(1)},${hd[1].toFixed(1)}) rotate(${rot.toFixed(1)})">`;
  o += `<circle r="${R.toFixed(1)}" fill="${skin}" stroke="#111" stroke-width="${(.018 * T.s).toFixed(1)}"/>`;
  const u = T.s, ex = [-.07, .07].map(v => (v + fx) * u * f), ey = (.025 - fy) * -u + 0, eh = Math.max(.004, .05 * fc.eye) * u;
  for (let i = 0; i < 2; i++) {
    o += `<ellipse cx="${ex[i].toFixed(1)}" cy="${(-.01 * u + fy * u).toFixed(1)}" rx="${(.045 * u).toFixed(1)}" ry="${eh.toFixed(1)}" fill="#fff" stroke="#111" stroke-width="${(.008 * u).toFixed(1)}"/>`;
    if (eh > .012 * u) o += `<circle cx="${(ex[i] + fc.px * .018 * u * f).toFixed(1)}" cy="${(-.01 * u + fy * u + fc.py * -.015 * u).toFixed(1)}" r="${Math.min(.02 * u, eh * .9).toFixed(1)}" fill="#111"/>`;
    const side = i === 0 ? -1 : 1, inner = side * -1; // inner side
    const by = -(.075 + .03 * fc.brow) * u + fy * u - .01 * u, tilt = fc.slope * .03 * u;
    const x1 = ex[i] - .045 * u, x2 = ex[i] + .045 * u; const innerIsRight = i === 0; // mata kiri: sisi dalam = kanan
    const yl = innerIsRight ? by - tilt * -1 : by + tilt * -1 + 0, yr = innerIsRight ? by + tilt * -1 * -1 : by - tilt * -1 * -1;
    const yIn = by + fc.slope * .03 * u, yOut = by - fc.slope * .01 * u;
    o += `<line x1="${x1.toFixed(1)}" y1="${(innerIsRight ? yOut : yIn).toFixed(1)}" x2="${x2.toFixed(1)}" y2="${(innerIsRight ? yIn : yOut).toFixed(1)}" stroke="#111" stroke-width="${(.012 * u).toFixed(1)}" stroke-linecap="round"/>`;
  }
  const my = (.09 + fy * -1) * u, mx = fx * u * 0.8, mw = .06 * u, sm = fc.smile;
  const open = clamp(fc.mouth, 0, 1);
  if (fc.shape === 'O') o += `<ellipse cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" rx="${(.025 * u).toFixed(1)}" ry="${((.02 + .03 * open) * u).toFixed(1)}" fill="#400" stroke="#111" stroke-width="${(.008 * u).toFixed(1)}"/>`;
  else if (open > .12 || fc.shape === 'A' || fc.shape === 'E') { const w = (fc.shape === 'E' ? .075 : .05) * u; o += `<path d="M${(mx - w).toFixed(1)},${(my - (sm * .02) * u).toFixed(1)} Q${mx.toFixed(1)},${(my + (sm * -.02 + .1 * open + .01) * u * 1.4).toFixed(1)} ${(mx + w).toFixed(1)},${(my - (sm * .02) * u).toFixed(1)} Q${mx.toFixed(1)},${(my - sm * .03 * u).toFixed(1)} ${(mx - w).toFixed(1)},${(my - sm * .02 * u).toFixed(1)}Z" fill="#400" stroke="#111" stroke-width="${(.008 * u).toFixed(1)}"/>`; }
  else o += `<path d="M${(mx - mw).toFixed(1)},${(my - sm * .018 * u).toFixed(1)} Q${mx.toFixed(1)},${(my + sm * .035 * u).toFixed(1)} ${(mx + mw).toFixed(1)},${(my - sm * .018 * u).toFixed(1)}" stroke="#111" stroke-width="${(.01 * u).toFixed(1)}" fill="none" stroke-linecap="round"/>`;
  if (T.hatStyle !== 'none') o += `<path d="M${(-R * .74).toFixed(1)},${(-R * .67).toFixed(1)} A${R.toFixed(1)},${R.toFixed(1)} 0 0 1 ${(R * .74).toFixed(1)},${(-R * .67).toFixed(1)} Z" fill="${hatc}" stroke="#111" stroke-width="${(.012 * u).toFixed(1)}"/>`;
  o += '</g>'; return o;
}
function svgSheet(rows, o = {}) { // rows: [{label, frames:[fr...], style}] -> SVG grid
  const cw = o.cw || 150, rh = o.rh || 190, lw = o.lw || 90, ncol = Math.max(...rows.map(r => r.frames.length));
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${lw + cw * ncol}" height="${rh * rows.length}" viewBox="0 0 ${lw + cw * ncol} ${rh * rows.length}"><rect width="100%" height="100%" fill="#f4efe4"/>`;
  rows.forEach((r, ri) => {
    s += `<text x="6" y="${ri * rh + 22}" font-family="DejaVu Sans, sans-serif" font-size="13" fill="#222">${r.label}</text>`;
    if (r.sub) s += `<text x="6" y="${ri * rh + 38}" font-family="DejaVu Sans, sans-serif" font-size="10" fill="#666">${r.sub}</text>`;
    r.frames.forEach((fr, ci) => { const T = Object.assign({ s: o.scale || 100, cx: fr.x, ox: lw + ci * cw + cw / 2, oy: ri * rh + rh - 20 }, r.style || {}); s += svgChar(fr, T); s += `<text x="${lw + ci * cw + 4}" y="${ri * rh + rh - 4}" font-family="DejaVu Sans, sans-serif" font-size="9" fill="#888">${fr.t.toFixed(2)}s</text>`; });
  });
  return s + '</svg>';
}

module.exports = { Character, simulate, ACTIONS, LOOPS, EMOTIONS, TRAGIC_SAFE, REACTIONS, DIM, defineAction, K, reactTo, lintBeats, lintAction, analyze, traceAction, svgSheet, svgChar };
