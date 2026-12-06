'use strict';
// Contoh: cara agent menambah aksi baru. Jalankan: node new_actions_examples.js
const { defineAction, K, lintAction } = require('./character_kit');

// DELIBERATE: wajib wind-up (key awal berlawanan arah dari aksi utama) -> aksi -> tahan -> kembali
defineAction({ name: 'bowDeep', kind: 'deliberate', dur: 2.0, keys: [
  K(0.00, {}),
  K(0.25, { lean: -.08, head: -.1, shL: .2, shR: .2 }),                          // wind-up: menegak sedikit ke belakang
  K(0.80, { lean: .75, crouch: .1, head: .3, shL: -.1, shR: -.1, elL: .1, elR: .1 }), // membungkuk dalam
  K(1.40, { lean: .72, head: .3 }),                                              // tahan
  K(2.00, { lean: .03, head: 0, crouch: 0, shL: .08, shR: .08 }) ] });

// REFLEX: key pertama <= 0,13 dtk, wajah ikut berubah, overshoot lewat spring
defineAction({ name: 'duck', kind: 'reflex', dur: 1.1, keys: [
  K(0.00, {}),
  K(0.07, { crouch: .6, lean: .3, head: .25, shL: 1.9, elL: 2.1, shR: 1.9, elR: 2.1, eye: .3, brow: .5, mouth: .4 }),
  K(0.45, { crouch: .45, lean: .25 }), K(1.10, { crouch: .1, lean: .05, shL: .3, elL: .5, shR: .3, elR: .5 }) ] });

// DELIBERATE dengan event: mendorong benda berat (event 'push' untuk partikel debu)
defineAction({ name: 'pushHeavy', kind: 'deliberate', dur: 1.8, events: [{ t: .5, ev: 'push' }], keys: [
  K(0.00, {}),
  K(0.22, { lean: -.12, crouch: .2, shL: .6, elL: 1.2, shR: .6, elR: 1.2 }),           // tarik napas, mundur sedikit
  K(0.50, { lean: .42, crouch: .3, shL: 1.45, elL: .1, shR: 1.45, elR: .1, head: .1 }), // dorong
  K(1.10, { lean: .45, crouch: .32, shL: 1.5, shR: 1.5 }),
  K(1.80, { lean: .03, crouch: 0, shL: .1, elL: .2, shR: .1, elR: .2, head: 0 }) ] });

if (require.main === module) for (const n of ['bowDeep', 'duck', 'pushHeavy']) { const r = lintAction(n); console.log((r.ok ? 'LOLOS ' : 'GAGAL ') + n, r.errors.join(' | '), r.warnings.join(' | ')); }
