'use strict';
// r5actions.js — aksi tambahan R5 untuk character_kit.js (P31–P33).
// Mendaftarkan aksi yang dipakai beat R5 tapi TIDAK ADA di kit:
//   carry (deliberate, hold) — membawa beban di dada (S2 Titus + pelanggan)
//   pull  (loop)             — menarik benda berat (S1 Titus menarik peel)
//   trace (loop)             — menelusur garis dengan jari (S13/S14 arkeolog)
//   brush (loop)             — menyikat cetakan (S14/S16 arkeolog)
//   shield (deliberate, hold) — menahan perisai / melindungi mata (S3/S4/S12)
//   + duck / bowDeep / pushHeavy (dari r5actions_examples.js — kit L __1).
// Pemetaan aksi lama -> kit baru (laporan migrasi):
//   carry      -> carry (BARU, deliberate+hold; dulu keyframe statis)
//   cower      -> coverHead (kit; lean .22-.30 + crouch .45-.55, lengan di atas kepala)
//   sad (aksi) -> slump (kit) + emote('sad'/'grief') (sad kini EMOSI, bukan aksi)
//   shake      -> shakeHead (kit; tidak dipakai di beat R4, tersedia)
//   beat       -> nod (kit; gestur ketuk kecil — beat lama = filler Aturan 27,
//                di kit baru lapisan idle sudah menjaga maxDead ~0)
//   walk/run loop -> walkTo(x, {speed, mode}) + gait ground-locked (kit)
//   pull (loop lama) -> pull (loop BARU di sini, tarikan berulang)
//   trace/brush/shield (r4actions.js) -> trace/brush (loop) + shield (deliberate, hold)
//   lift/point/wave/flinch/shock/lookThrough/pour/dig/write/row/fall/getUp/
//   think/celebrate/nod/stumble/throwObj -> SUDAH ADA di kit (nama sama).
// Semua aksi baru di bawah lolos lintAction (dicek bila file dijalankan langsung).
const { defineAction, K, lintAction, LOOPS } = require('./character_kit');
require('./r5actions_examples'); // side effect: daftarkan duck, bowDeep, pushHeavy

// carry: mengangkat beban ke dada lalu MENAHAN (hold:true — pose bertahan
// sampai aksi berikut; tanpa hold, _restBody menjatuhkan lengan setelah dur).
// Wind-up lean +.10 (berlawanan dengan lean -.12 saat menahan) = antisipasi linter.
defineAction({ name: 'carry', kind: 'deliberate', dur: 3.0, hold: true, keys: [
  K(0.00, {}),
  K(0.25, { lean: .10, crouch: .08, shL: .4, elL: .6, shR: .4, elR: .6, head: .05 }),
  K(0.60, { lean: -.12, crouch: .05, shL: 1.2, elL: 1.4, shR: 1.15, elR: 1.35, head: -.05 }),
  K(3.00, { lean: -.12, crouch: .05, shL: 1.2, elL: 1.4, shR: 1.15, elR: 1.35, head: -.05 }) ] });

// pull: tarikan berulang ke arah badan (loop; amplitudo lengan ±.2 rad).
LOOPS.pull = (t) => ({ lean: .15 + .1 * Math.sin(t * 3), crouch: .15,
  shL: 1.2 + .2 * Math.sin(t * 3), elL: .6,
  shR: 1.2 + .2 * Math.sin(t * 3 + .5), elR: .6, head: .05 });

// trace: telunjuk menyapu garis perlahan (loop; sapuan ±.22 rad).
LOOPS.trace = (t) => ({ shR: 1.2 + .22 * Math.sin(t * 1.8), elR: .15, lean: .15,
  head: .1, shL: .3, elL: .5, nod: .05 * Math.sin(t * 1.8) }); // R5motion1: amp .15->.22, freq 1.2->1.8 (S11 insert tangan+quill lebih hidup)

// brush: sikat kecil-cepat di atas permukaan (loop; sapuan ±.2 rad @5 Hz).
LOOPS.brush = (t) => ({ shR: 1.0 + .2 * Math.sin(t * 5), elR: 1.0 + .1 * Math.sin(t * 5 + 1),
  lean: .2, head: .25, shL: .4, elL: .8 });

// shield: lengan naik menahan perisai / melindungi mata, lalu TAHAN (hold:true).
// Wind-up lean -.06 (berlawanan dengan lean +.08 saat menahan) = antisipasi linter.
defineAction({ name: 'shield', kind: 'deliberate', dur: 1.5, hold: true, keys: [
  K(0.00, {}),
  K(0.20, { lean: -.06, shL: .5, elL: 1.0, shR: .5, elR: 1.0, head: -.05 }),
  K(0.50, { lean: .08, shL: 2.2, elL: .3, shR: 2.0, elR: .5, head: .1 }),
  K(1.50, { lean: .08, shL: 2.2, elL: .3, shR: 2.0, elR: .5, head: .1 }) ] });

// ---- R5fix1: port dari action_library.js (DERAJAT -> RADIAN, x pi/180) ----
// Perintah L 17:52 (hybrid): HANYA aksi terdaftar di bawah; driver R5 TIDAK
// diganti ke library. hp/kn library dilipat ke crouch (+ mode driver).
// Setiap aksi lolos lintAction (cek di bawah) + test reel 4-6 dtk (§3).

// handOver 1.2 dtk (library: sh 60->88, el 70->15, to 6, event release 0.6)
// -> S2 serah-terima roti. Wind-up lean -0.08 (berlawanan +0.10) = antisipasi.
defineAction({ name: 'handOver', kind: 'deliberate', dur: 1.2, events: [{ t: 0.6, ev: 'release' }], keys: [
  K(0.00, {}),
  K(0.20, { lean: -.08, shL: 1.0, elL: 1.2, shR: 1.0, elR: 1.2 }),
  K(0.50, { lean: .10, shL: 1.54, elL: .26, shR: 1.54, elR: .26, head: .05 }),
  K(0.70, { lean: .10, shL: 1.54, elL: .26, shR: 1.54, elR: .26 }),
  K(1.20, { lean: 0, shL: .17, elL: .17, shR: .17, elR: .17 }) ] });

// receiveItem 1.4 dtk hold (library: sh 80->75, el 40->80->100, hn 8->18,
// to 4, event grab 0.4) -> S2 pelanggan menerima roti.
defineAction({ name: 'receiveItem', kind: 'deliberate', dur: 1.4, hold: true, events: [{ t: 0.4, ev: 'grab' }], keys: [
  K(0.00, {}),
  K(0.20, { lean: -.06, shL: 1.40, elL: .70, shR: 1.40, elR: .70, head: .14 }),
  K(0.60, { lean: .12, shL: 1.31, elL: 1.40, shR: 1.31, elR: 1.40, head: .31 }),
  K(1.40, { lean: .12, shL: 1.05, elL: 1.75, shR: 1.05, elR: 1.75, head: .31 }) ] });

// walkPanic 2.0 dtk deliberate (library loop gait(40,60,12,45,60): lengan
// memompa +-45 dtk, siku 60, lean 12, crouch .25, wajah panik).
// Deliberate BUKAN loop: kit update() mematikan loop saat walkTo jalan —
// aksi deliberate jalan BERSAMA walkTo(run) + driver mode run (kaki toon).
defineAction({ name: 'walkPanic', kind: 'deliberate', dur: 2.0, keys: [
  K(0.00, { lean: .21, crouch: .25, elL: 1.05, elR: 1.05, eye: 1, brow: 1, mouth: .8 }),
  K(0.50, { lean: .21, crouch: .25, shL: .79, shR: -.79, elL: 1.05, elR: 1.05 }),
  K(1.00, { lean: .21, crouch: .25, shL: -.79, shR: .79, elL: 1.05, elR: 1.05 }),
  K(1.50, { lean: .21, crouch: .25, shL: .79, shR: -.79, elL: 1.05, elR: 1.05 }),
  K(2.00, { lean: .21, crouch: .25, shL: 0, shR: 0, elL: 1.05, elR: 1.05 }) ] });

// cower 1.6 dtk hold (library: to 32, hn 26, sh 55-60, el 130-135,
// hp 50/45, kn 90/85, sq -0.06) -> S8. Wind-up lean -0.08 (berlawanan +0.56).
defineAction({ name: 'cower', kind: 'deliberate', dur: 1.6, hold: true, keys: [
  K(0.00, {}),
  K(0.15, { lean: -.08 }),
  K(0.50, { lean: .56, head: .45, shL: 2.2, elL: 2.0, shR: 2.2, elR: 2.0, crouch: .55, sq: -.06, eye: 1, brow: 1, mouth: .5 }),
  K(1.60, { lean: .56, head: .45, crouch: .55, shL: 2.2, elL: 2.0, shR: 2.2, elR: 2.0 }) ] }); // R5fix2 (butir 8): sh .96/1.05->2.2 + lengan DIPERTAHANKAN di kunci akhir — dulu kunci akhir tanpa lengan (lengan kembali gantung 0,1 dtk setelah puncak) + coverK hanya 0,45 (lengan setengah naik, terbaca menggantung f743); kini coverK=1,0 (lengan di atas kepala, meringkuk terbaca)

// readScroll 1.2 dtk hold (library: sh 75, el 70, hn 18, to 4) -> S11.
// Wind-up lean -0.06 (berlawanan +0.07).
defineAction({ name: 'readScroll', kind: 'deliberate', dur: 1.2, hold: true, keys: [
  K(0.00, {}),
  K(0.20, { lean: -.06, shL: .4, elL: .5, shR: .4, elR: .5 }),
  K(0.40, { lean: .12, shL: 1.31, elL: 1.22, shR: 1.31, elR: 1.22, head: .31 }),
  K(1.20, { lean: .12, shL: 1.31, elL: 1.22, shR: 1.31, elR: 1.22, head: .31 }) ] });

// brushDust LOOP 1.6 dtk (library: to 35, hn 30, shR 70+-10, elR 70-+30,
// shL 40, elL 70, hpL 20, knL/knR 30 -> crouch .25) -> S14/S16.
// Menggantikan loop brush ad-hoc (lean .2) bila butuh tekuk dalam 35 dtk.
// R5fix2 (butir 6): lean .61->.25 + head .52->.30 — lean 35 dtk di front view
// terbaca JATUH menyamping; condong ke depan diwakili mode sit + crouch +
// reach + touch (driver), bukan lean samping.
LOOPS.brushDust = (t) => ({ lean: .25, head: .30, crouch: .25,
  shR: 1.22 + .24 * Math.sin(t * 3.93), elR: 1.22 - .65 * Math.sin(t * 3.93),
  shL: .70, elL: 1.22 }); // R5motion1: amp shR .17->.24, elR .52->.65 (S14 4,6/8% — sapuan lebih lebar; freq TETAP 3.93: sin di f1290=0,50, f1318≈0,007, f1340=0,25 — semua ≥0 → shR≥1,22 → reachK=1,0 di semua frame gate, sentuhan lantai TIDAK berubah; loop TIDAK boleh dipotong deliberate lain — fix4)

// pourHold LOOP 1.6 dtk (R5fix5 — S17 P34 demo-motion GAGAL): tuang plester
// adalah pose BERKELANJUTAN, bukan aksi 2,2 dtk. pourDown deliberate berakhir
// di f1622 + dipotong beat nod t=1.2/2.0/3.8 -> driver hanya mengisi liftK
// saat active===pourDown -> kendi jatuh ke pinggang (liftK undefined) sementara
// stream tetap panjang (lepas f1596-1635 + ekor f1674-1693, pourK 0.27->1.00).
// Loop ini menahan kendi terangkat + miring di bahu selama tuang penuh
// (f1556-1693). liftK JENUH 0.80 untuk shR>=1.22, jadi goyangan kecil
// (shR 1.92+-0.10) TIDAK menggerakkan kendi dari bibir stream — sambungan
// stabil di semua framing. head .12 + ayunan lambat = anggukan hormat
// kontinu (pengganti beat nod yang dicabut). shL/elL = rest (tangan kiri diam).
LOOPS.pourHold = (t) => ({ lean: .21, head: .12 + .04 * Math.sin(t * 2.6), crouch: 0,
  shR: 1.92 + .10 * Math.sin(t * 3.93), elR: .87 - .05 * Math.sin(t * 3.93),
  shL: .08, elL: .15 });

// kneel 1.6 dtk hold (library: hpL 90, hpR 20, knL 140, knR 120, to 8,
// hn 16 -> crouch .85, lean .14, head .28) -> S16. Wind-up lean -0.06.
defineAction({ name: 'kneel', kind: 'deliberate', dur: 1.6, hold: true, keys: [
  K(0.00, {}),
  K(0.30, { lean: -.06 }),
  K(0.90, { crouch: .85, lean: .14, head: .28, shL: .26, shR: .26 }),
  K(1.60, { crouch: .85, lean: .14, head: .28 }) ] });

// kneelPray 2.0 dtk hold (library: sh 60, el 135, hn 24, to 10,
// hpL 90, hpR 25, knL 140, knR 120) -> S16. Wind-up lean -0.06.
defineAction({ name: 'kneelPray', kind: 'deliberate', dur: 2.0, hold: true, keys: [
  K(0.00, {}),
  K(0.30, { lean: -.12 }),
  K(1.00, { crouch: .85, lean: .17, head: .42, shL: 1.05, elL: 2.36, shR: 1.05, elR: 2.36 }),
  K(2.00, { crouch: .85, lean: .12, head: .34, shL: .95, elL: 2.26, shR: .95, elR: 2.26 }) ] }); // R5fix1: kunci akhir micro-sway (bukan identik) — hold 1,0 dtk tetap bernafas, maxDead < 1,0 dtk

// digReveal 2.4 dtk hold (library: to 45->40->20->14, hpL 20, knL/knR 30,
// sh 70->90->20, hn 24->30->-8, event reveal 1.8, emosi awe) -> S16 K3.
// Wind-up lean -0.08 di 0.12 dtk (berlawanan +0.79).
// R5fix2 (butir 6): lean .79/.70->.30/.25 + head .42/.52->.20/.25 —
// lean 45 dtk di front view terbaca JATUH; membungkuk ke depan diwakili
// mode sit + crouch + reach + touch (driver), bukan lean samping.
defineAction({ name: 'digReveal', kind: 'deliberate', dur: 2.4, hold: true, events: [{ t: 1.8, ev: 'reveal' }], keys: [
  K(0.00, {}),
  K(0.12, { lean: -.08 }),
  K(0.30, { lean: .30, crouch: .25, shL: 1.22, shR: 1.22, head: .20 }),
  K(1.20, { lean: .25, shL: 1.57, shR: 1.57, elL: .52, elR: .52, head: .25 }),
  K(1.80, { lean: .22, head: -.14, shL: .35, shR: .35, elL: 1.05, elR: 1.05, crouch: .10 }),
  K(2.40, { lean: .18, head: -.17, crouch: .10 }) ] });

// pourDown 2.2 dtk (library: shR 65->85->110->118, elR 70->55->50->48,
// to 8->12, hn 14, event pour 1.2) -> S17. Wind-up lean -0.06 di 0.15 dtk.
defineAction({ name: 'pourDown', kind: 'deliberate', dur: 2.2, events: [{ t: 1.2, ev: 'pour' }], keys: [
  K(0.00, {}),
  K(0.15, { lean: -.06, shR: .5, elR: 1.4 }),
  K(0.30, { lean: .14, shR: 1.13, elR: 1.22 }),
  K(0.80, { lean: .21, shR: 1.48, elR: .96, head: .12 }), // R5fix2: head .24->.12 (head droop ~20 dtk f1666 — kepala menunduk berlebihan saat menuang)
  K(1.20, { lean: .21, shR: 1.92, elR: .87, chest: .07, head: .12 }),
  K(1.90, { lean: .21, shR: 2.06, elR: .84, head: .12 }),
  K(2.20, { lean: .05, shR: 1.40, elR: 1.05 }) ] });

// pullCart 2.0 dtk hold (R5fix2, butir 9 — S13, otorisasi L 17:44:
// defineAction -> lintAction -> test reel). Mendorong gerobak sambil jalan:
// condong ke depan + kedua lengan ke depan-bawah ke gagang + crouch ringan.
// Dipakai bersama walk (driver: walkTo + play, pola walkPanic).
defineAction({ name: 'pullCart', kind: 'deliberate', dur: 2.0, hold: true, keys: [
  K(0.00, {}),
  K(0.15, { lean: -.06, shL: .2, shR: .2 }), // wind-up: condong ke belakang dulu (antisipasi, syarat lint)
  K(0.35, { lean: .06, shL: .6, shR: .6, elL: .6, elR: .6 }),
  K(0.60, { lean: .12, crouch: .10, head: .05, shL: 1.20, elL: .30, shR: 1.20, elR: .30 }),
  K(2.00, { lean: .12, crouch: .10, head: .05, shL: 1.20, elL: .30, shR: 1.20, elR: .30 }) ] });

// pourBucket 2.6 dtk hold (library: to 20->8->-4, sh 60->100->130,
// event pour 1.6) -> S17 (alternatif hold). Wind-up lean -0.08 di 0.2 dtk.
defineAction({ name: 'pourBucket', kind: 'deliberate', dur: 2.6, hold: true, events: [{ t: 1.6, ev: 'pour' }], keys: [
  K(0.00, {}),
  K(0.20, { lean: -.08 }),
  K(0.40, { lean: .35, shL: 1.05, shR: 1.05, elL: .52, elR: .52, crouch: .15 }),
  K(1.00, { lean: .14, shL: 1.75, shR: 1.75, elL: .87, elR: .87 }),
  K(1.60, { lean: -.07, shL: 2.27, shR: 2.18, elL: .70, elR: .70 }),
  K(2.60, { lean: -.07, shL: 2.27, shR: 2.18, elL: .70, elR: .70 }) ] });

if (require.main === module) {
  const { ACTIONS } = require('./character_kit');
  const names = ['carry', 'pull', 'trace', 'brush', 'shield', 'duck', 'bowDeep', 'pushHeavy',
    'handOver', 'receiveItem', 'walkPanic', 'cower', 'readScroll', 'brushDust', 'kneel', 'kneelPray', 'digReveal', 'pourDown', 'pourBucket', 'pullCart'];
  let fail = 0;
  for (const n of names) {
    const r = lintAction(n);
    console.log((r.ok ? 'LOLOS  ' : 'GAGAL  ') + n, r.errors.join(' | '), r.warnings.join(' | '));
    if (!r.ok) fail++;
  }
  console.log('aksi terdaftar:', Object.keys(ACTIONS).length, 'loop:', Object.keys(LOOPS).length);
  console.log(fail ? fail + ' GAGAL' : 'SEMUA LOLOS');
  process.exit(fail ? 1 : 0);
}
module.exports = {};
