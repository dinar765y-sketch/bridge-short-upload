// Bertani as one three.js scene: a Neolithic valley — hunter's path in the
// west, a golden wild-wheat field under melting ice hills in the north, the
// first tilled plot, clay pots, a wooden animal pen, the Yangtze rice paddy
// in the south-west, and the growing village in the east.
// update(id, f, camera) poses everything for shot `id` at frame f (pure function).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { V, lam, phong, Kit, kitClone } from "../bridge/build";
import { ctex, grassHD, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, untone } from "../bridge/shade";
import { NOINK, noInkFallback } from "../bridge/ink";
import { Pool, Actor, Fx, bertaniStage } from "./cast";
import { FPS, SHOTS, camAt, iceAt, sproutAt, sunCycleAt, cutAt, herdAt, dayArcAt, smooth, V3, ShotDef } from "./story";

const KENNEY = ["tree_cone", "tree_oak", "tree_default", "plant_bush", "plant_bushDetailed", "lantern", "cart", "stall-green", "stall-red", "hedge"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
/** pelat teks diegetik (pola Pompeii): teks kapital tebal di bidang 3D. */
const makeTextPlate = (key: string, lines: string[], w: number, h: number, bg = "#e8dcc0", fg = "#2a2018") => {
  const tex = ctex(key, 512, 256, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(14, 14, 484, 228);
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
    const n = lines.length;
    const size = n === 1 ? 76 : 58;
    g.font = `bold ${size}px sans-serif`;
    const tw = Math.max(...lines.map((s) => g.measureText(s).width));
    if (tw > 440) g.font = `bold ${Math.floor(size * 440 / tw)}px sans-serif`;
    lines.forEach((s, i) => g.fillText(s, 256, n === 1 ? 128 : 82 + i * 92));
  });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })));
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), new THREE.MeshBasicMaterial({ color: bg }));
  back.position.z = -0.011; g.add(back);
  return g;
};
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
type Mats = Record<string, THREE.Material>;

export class BertaniWorld {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden" | "dusk", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private ice: THREE.Mesh[] = [];
  private puddle: THREE.Mesh;
  private wheatStems: THREE.InstancedMesh; private wheatHeads: THREE.InstancedMesh;
  private wheatBase: { x: number; z: number; h: number; r: number }[] = [];
  private lastCutBucket = -1;
  private sprouts: THREE.InstancedMesh;
  private seedlings: THREE.InstancedMesh;
  private animals: { g: THREE.Group; head: THREE.Object3D; sx: number; sz: number; ex: number; ez: number; seed: number }[] = [];
  private plate12000: THREE.Group; private plateYangtze: THREE.Group; private platePetani: THREE.Group;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();
  private tmpC = new THREE.Color();
  private dummy = new THREE.Object3D();

  constructor(kit: Kit) {
    const R = this.root, M: Mats = {};
    // ---- sky + light (pola Pompeii) ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)), dusk: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.dusk.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m); R.add(m);
    }
    // ---- materials ----
    M.grass = lam("bertaniGrass", () => { const t = grassHD(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(28, 28); return { map: t }; });
    M.dirt = lam("bertaniDirt", () => ({ color: "#8a6a4a" }));
    M.soil = lam("bertaniSoil", () => ({ color: "#5d4630" }));
    M.wood = lam("bertaniWood", () => ({ color: "#8a5a3c" }));
    M.woodDark = lam("bertaniWoodD", () => ({ color: "#6e452a" }));
    M.plaster = lam("bertaniPlaster", () => ({ color: "#d9c39a" }));
    M.thatch = lam("bertaniThatch", () => ({ color: "#b08d4f" }));
    M.rock = lam("bertaniRock", () => ({ color: "#8d8578" }));
    M.hill = lam("bertaniHill", () => ({ color: "#6f7f5e" }));
    M.ice = phong("bertaniIce", () => ({ color: "#cfe6f5", shininess: 90 }));
    M.water = phong("bertaniWater", () => ({ color: "#7fb0c8", shininess: 80, transparent: true, opacity: 0.85 }));
    M.mud = lam("bertaniMud", () => ({ color: "#6e5136" }));
    M.stem = lam("bertaniStem", () => ({ color: "#dcb95e" }));
    M.head = lam("bertaniHead", () => ({ color: "#eec95c" }));
    M.fieldFloor = lam("bertaniFieldFloor", () => ({ color: "#b39a48" }));
    M.sprout = lam("bertaniSprout", () => ({ color: "#58a83c" }));
    M.clay = lam("bertaniClay", () => ({ color: "#b06a42" }));
    M.sack = lam("bertaniSack", () => ({ color: "#c2a878" }));
    M.goat = lam("bertaniGoat", () => ({ color: "#9a8d7c" }));
    M.goatD = lam("bertaniGoatD", () => ({ color: "#5d5044" }));
    M.sheep = lam("bertaniSheep", () => ({ color: "#e8e2d4" }));
    M.leaf = lam("bertaniLeaf", () => ({ color: "#4a9142" }));
    const box = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, parent: THREE.Object3D = R, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    const cyl = (mat: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, parent: THREE.Object3D = R, seg = 10) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    // ---- ground + path ----
    const ground = new THREE.Mesh(new THREE.CircleGeometry(300, 40), M.grass);
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; R.add(ground);
    box(M.dirt, 46, 0.04, 3.2, -2, 0.02, 9.5); // jalur pemburu / jalan desa (barat-timur)
    box(M.dirt, 3.2, 0.04, 30, 13, 0.02, 6);    // jalan ke desa dari selatan
    // ---- hills + melting ice (utara) ----
    for (let i = 0; i < 6; i++) {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(34 + hh(i, 2) * 22, 15 + hh(i, 5) * 9, 7), M.hill);
      hill.position.set(-90 + i * 36, 0, -78 - (i % 2) * 18); hill.castShadow = false; hill.receiveShadow = true; R.add(hill);
    }
    for (let i = 0; i < 5; i++) {
      const slab = box(M.ice, 5 + hh(i, 8) * 4, 1.6 + hh(i, 9) * 1.2, 3.6, -27 + i * 8, 0.8, -31 - (i % 2) * 3, R, hh(i, 4) * 0.8);
      this.ice.push(slab);
    }
    // dua lempeng ekstra di sektor NE: tertangkap kamera S2b (shot 2 = es mencair)
    this.ice.push(box(M.ice, 6.5, 3.4, 4.2, 10.5, 0.8, -26.5, R, 0.3));
    this.ice.push(box(M.ice, 5.0, 2.7, 3.6, 16.5, 0.8, -28.5, R, 0.9));
    this.puddle = new THREE.Mesh(new THREE.CircleGeometry(6, 20), M.water);
    this.puddle.rotation.x = -Math.PI / 2; this.puddle.position.set(-16, 0.05, -28); R.add(this.puddle);
    // ---- wheat field (instanced): batang + kepala, basis di tanah ----
    box(M.fieldFloor, 70, 0.05, 24, -1, 0.025, -15); // lantai kering keemasan di bawah ladang
    const NW = 1500;
    const stemGeo = new THREE.CylinderGeometry(0.03, 0.042, 1.05, 5); stemGeo.translate(0, 0.525, 0);
    const headGeo = new THREE.SphereGeometry(0.16, 7, 6); headGeo.scale(0.62, 1.5, 0.62); headGeo.translate(0, 1.2, 0);
    this.wheatStems = new THREE.InstancedMesh(stemGeo, M.stem, NW);
    this.wheatHeads = new THREE.InstancedMesh(headGeo, M.head, NW);
    for (let i = 0; i < NW; i++) {
      let x = -34 + hh(i, 11) * 66, z = -26 + hh(i, 12) * 22;
      if (x > 8 && z > -16) z = -16 - hh(i, 13) * 10; // hindari area desa
      this.wheatBase.push({ x, z, h: 0.85 + hh(i, 14) * 0.5, r: hh(i, 15) * Math.PI * 2 });
    }
    this.wheatStems.castShadow = false; this.wheatHeads.castShadow = false;
    R.add(this.wheatStems, this.wheatHeads);
    this.layoutWheat(0);
    // ---- tilled plot + sprouts (petak tabur di (-6, 2)) ----
    box(M.soil, 10, 0.1, 7, -6, 0.05, 2);
    for (let i = 0; i < 5; i++) box(M.dirt, 9.4, 0.05, 0.3, -6, 0.11, -0.6 + i * 1.3);
    const NS = 130;
    const sproutGeo = new THREE.ConeGeometry(0.07, 0.34, 5); sproutGeo.translate(0, 0.17, 0);
    this.sprouts = new THREE.InstancedMesh(sproutGeo, M.sprout, NS);
    for (let i = 0; i < NS; i++) {
      const gx = -10.6 + (i % 13) * 0.78, gz = -0.9 + Math.floor(i / 13) * 0.62;
      this.dummy.position.set(gx, 0.1, gz); this.dummy.rotation.set(0, hh(i, 21) * 3, 0);
      this.dummy.scale.setScalar(0.8 + hh(i, 22) * 0.5); this.dummy.updateMatrix();
      this.sprouts.setMatrixAt(i, this.dummy.matrix);
    }
    this.sprouts.instanceMatrix.needsUpdate = true;
    R.add(this.sprouts);
    // ---- clay pots (gerabah) di (5.5,-1) ----
    const potProfile: THREE.Vector2[] = [];
    [[0.02, 0], [0.3, 0.04], [0.44, 0.3], [0.4, 0.62], [0.24, 0.78], [0.3, 0.88]].forEach(([a, b]) => potProfile.push(new THREE.Vector2(a, b)));
    const potGeo = new THREE.LatheGeometry(potProfile, 12);
    [[5.2, -1.2, 0], [6.0, -0.7, 0.4], [5.6, -1.9, 0.9], [6.4, -1.5, 0.2]].forEach(([x, z, ry], i) => {
      const p = new THREE.Mesh(potGeo, M.clay);
      p.position.set(x, 0, z); p.rotation.y = ry; if (i === 3) { p.rotation.z = 1.35; p.position.y = 0.3; }
      p.castShadow = true; R.add(p);
    });
    // ---- animal pen (kandang x 10..20, z -8..2) ----
    const fence = (x0: number, z0: number, x1: number, z1: number, gapAt = -1, rails = true) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(len / 1.6));
      for (let i = 0; i <= n; i++) {
        const u = i / n, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u;
        if (gapAt >= 0 && Math.abs(u - gapAt) < 0.09) continue; // celah gerbang
        cyl(M.woodDark, 0.07, 0.08, 1.15, x, 0.57, z);
      }
      if (rails) for (const ry of [0.42, 0.85]) {
        const rail = box(M.wood, len, 0.09, 0.09, (x0 + x1) / 2, ry, (z0 + z1) / 2);
        rail.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      }
    };
    fence(10, -8, 20, -8); fence(20, -8, 20, 2); fence(20, 2, 10, 2);
    fence(10, 2, 10, -8, 0.92, false); // sisi barat: gerbang di ujung selatan (tanpa palang)
    // ---- animals (kambing + domba, dibangun dari primitif toon) ----
    const makeAnimal = (kind: "goat" | "sheep", seed: number): { g: THREE.Group; head: THREE.Object3D } => {
      const g = new THREE.Group();
      const bodyMat = kind === "sheep" ? M.sheep : (seed % 2 ? M.goat : M.goatD);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 9), bodyMat);
      body.scale.set(1.05, 0.78, 0.66); body.position.y = 0.66; body.castShadow = true; g.add(body);
      if (kind === "sheep") { // wol: bola-bola kecil menumpuk
        for (let i = 0; i < 5; i++) {
          const w = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), M.sheep);
          w.position.set(-0.3 + i * 0.16, 0.86 + (i % 2) * 0.08, (i % 3 - 1) * 0.14); g.add(w);
        }
      }
      const head = new THREE.Group(); head.position.set(0.55, 0.82, 0);
      const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.24), kind === "sheep" ? M.goatD : bodyMat);
      skull.castShadow = true; head.add(skull);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.18), bodyMat);
      snout.position.set(0.2, -0.05, 0); head.add(snout);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.09), bodyMat);
        ear.position.set(-0.05, 0.08, s * 0.17); ear.rotation.x = s * 0.5; head.add(ear);
        if (kind === "goat") {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.24, 5), M.goatD);
          horn.position.set(-0.08, 0.2, s * 0.08); horn.rotation.z = 0.6; head.add(horn);
        }
      }
      g.add(head);
      for (const [lx, lz] of [[-0.3, -0.16], [-0.3, 0.16], [0.3, -0.16], [0.3, 0.16]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.55, 6), kind === "sheep" ? M.goatD : bodyMat);
        leg.position.set(lx, 0.27, lz); g.add(leg);
      }
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 5), bodyMat);
      tail.position.set(-0.55, 0.78, 0); tail.rotation.z = -0.7; g.add(tail);
      R.add(g);
      return { g, head };
    };
    for (let i = 0; i < 9; i++) {
      const kind = i % 2 ? "sheep" : "goat";
      const a = makeAnimal(kind as "goat" | "sheep", i);
      const sx = 5.5 + (i % 3) * 1.1 + hh(i, 31) * 0.6, sz = -11 + Math.floor(i / 3) * 1.7;
      const ex = 12 + (i % 4) * 1.9, ez = -5.6 + (i % 3) * 2.3;
      this.animals.push({ ...a, sx, sz, ex, ez, seed: i });
    }
    // ---- Yangtze paddy (-26, 16) + river ----
    box(M.mud, 18, 0.12, 11, -26, 0.02, 16);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(17.2, 10.2), M.water);
    water.rotation.x = -Math.PI / 2; water.position.set(-26, 0.1, 16); R.add(water);
    for (const [w, d, x, z] of [[18.6, 0.5, -26, 10.4], [18.6, 0.5, -26, 21.6], [0.5, 11.6, -35.3, 16], [0.5, 11.6, -16.7, 16]] as const)
      box(M.dirt, w, 0.34, d, x, 0.17, z);
    const river = new THREE.Mesh(new THREE.PlaneGeometry(90, 14), M.water);
    river.rotation.x = -Math.PI / 2; river.position.set(-26, 0.04, 31); R.add(river);
    const NSE = 90;
    const seedGeo = new THREE.ConeGeometry(0.06, 0.3, 5); seedGeo.translate(0, 0.15, 0);
    this.seedlings = new THREE.InstancedMesh(seedGeo, M.sprout, NSE);
    for (let i = 0; i < NSE; i++) {
      const gx = -33.5 + (i % 10) * 1.65, gz = 12.2 + Math.floor(i / 10) * 0.95;
      this.dummy.position.set(gx, 0.08, gz); this.dummy.rotation.set(0, hh(i, 41) * 3, 0);
      this.dummy.scale.setScalar(0.85 + hh(i, 42) * 0.4); this.dummy.updateMatrix();
      this.seedlings.setMatrixAt(i, this.dummy.matrix);
    }
    this.seedlings.instanceMatrix.needsUpdate = true;
    R.add(this.seedlings);
    // ---- village (timur): gubuk + lumbung + kios + gerobak + pohon ----
    const hut = (x: number, z: number, w: number, d: number, h: number, ry = 0) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; R.add(g);
      box(M.plaster, w, h, d, 0, h / 2, 0, g);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) * 0.62, h * 0.75, 4), M.thatch);
      roof.position.y = h + h * 0.36; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
      box(M.woodDark, 0.7, 1.1, 0.06, 0, 0.55, d / 2 + 0.02, g);
      return g;
    };
    hut(16, -10, 3.4, 3, 2.2, 0.2); hut(20.5, -13, 4, 3.4, 2.5, -0.15); hut(25.5, -9.5, 3.2, 2.8, 2.1, 0.4);
    hut(28.5, -3, 3.6, 3, 2.3, -0.3); hut(14.5, -14.5, 2.8, 2.6, 2.0, 0.1);
    // lumbung: gubuk di atas tiang + karung + tumpukan gandum
    const gr = new THREE.Group(); gr.position.set(22, 0, -5); R.add(gr);
    for (const [lx, lz] of [[-1.2, -1], [-1.2, 1], [1.2, -1], [1.2, 1]]) cyl(M.woodDark, 0.09, 0.09, 1.1, lx, 0.55, lz, gr);
    box(M.plaster, 3.2, 1.9, 2.8, 0, 2.0, 0, gr);
    const grRoof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.5, 4), M.thatch);
    grRoof.position.y = 3.7; grRoof.rotation.y = Math.PI / 4; grRoof.castShadow = true; gr.add(grRoof);
    for (let i = 0; i < 4; i++) {
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 7), M.sack);
      sack.scale.set(1, 0.78, 0.8); sack.position.set(-1.6 + (i % 2) * 0.85, 0.32 + Math.floor(i / 2) * 0.55, 1.9); sack.castShadow = true; gr.add(sack);
    }
    const pile = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.7, 10), M.head);
    pile.position.set(23.8, 0.35, -2.6); pile.castShadow = true; R.add(pile);
    const stall = kitClone(kit, "stall-green", 2.6); if (stall) { stall.position.set(18, 0, 4.5); stall.rotation.y = -0.4; R.add(stall); }
    const cart = kitClone(kit, "cart", 1.4); if (cart) { cart.position.set(12, 0, 7.5); cart.rotation.y = 0.7; R.add(cart); }
    // pohon + semak penanda ruang
    const trees: [string, number, number, number][] = [
      ["tree_oak", -18, -2, 5.5], ["tree_default", -14, 16, 4.6], ["tree_cone", -20, 8, 4.2],
      ["tree_oak", 30, 6, 5.2], ["tree_default", 8, -14, 4.8], ["tree_cone", -38, 24, 5],
      ["tree_oak", -36, 6, 5.4], ["plant_bush", -13, -7, 0.9], ["plant_bushDetailed", 4, 12, 1.2],
      ["plant_bush", 24, 1, 1.0], ["hedge", 10.5, 10.5, 1.1],
    ];
    for (const [name, x, z, h] of trees) {
      const o = kitClone(kit, name, h);
      if (o) { o.position.set(x, 0, z); o.rotation.y = hh(x * 3 + z, 51) * 3; R.add(o); }
    }
    // batu-batu di jalur pemburu
    for (let i = 0; i < 7; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + hh(i, 61) * 0.45), M.rock);
      rock.position.set(-20 + hh(i, 62) * 26, 0.2, 5 + hh(i, 63) * 9); rock.castShadow = true; R.add(rock);
    }
    // ---- plates (diegetik, lifetime per shot di update) ----
    this.plate12000 = makeTextPlate("plate12000", ["12.000 TAHUN LALU"], 3.0, 1.5);
    this.plate12000.position.set(-12.2, 2.8, 5.6); this.plate12000.rotation.y = 0.45; R.add(this.plate12000);
    this.plateYangtze = makeTextPlate("plateYangtze", ["YANGTZE", "9.000 TAHUN LALU"], 1.8, 0.95);
    this.plateYangtze.position.set(-27.3, 2.0, 16.8); this.plateYangtze.rotation.y = 0.3; R.add(this.plateYangtze);
    this.platePetani = makeTextPlate("platePetani", ["PETANI PERTAMA"], 3.6, 1.8);
    this.platePetani.position.set(11.8, 3.2, -1.5); this.platePetani.rotation.y = 0.15; R.add(this.platePetani);
  }

  private layoutWheat(cutK: number) {
    for (let i = 0; i < this.wheatBase.length; i++) {
      const b = this.wheatBase[i];
      const cut = hh(i, 71) < cutK;
      const sy = cut ? 0.16 : b.h;
      this.dummy.position.set(b.x, 0, b.z);
      this.dummy.rotation.set(cut ? 0.5 : 0, b.r, cut ? 0.9 : 0);
      this.dummy.scale.set(1, sy, 1); this.dummy.updateMatrix();
      this.wheatStems.setMatrixAt(i, this.dummy.matrix);
      this.dummy.position.y = cut ? 0.1 : 0; this.dummy.updateMatrix();
      this.wheatHeads.setMatrixAt(i, this.dummy.matrix);
    }
    this.wheatStems.instanceMatrix.needsUpdate = true;
    this.wheatHeads.instanceMatrix.needsUpdate = true;
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(L.az), el = THREE.MathUtils.degToRad(L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    this.plate12000.visible = id === 1;
    this.plateYangtze.visible = id === 7;
    this.platePetani.visible = id === 10;
    const t = f / FPS, s = SHOTS[id - 1], L = LIGHTS[s.light];
    // ---- camera ----
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    // ---- light rig ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L).clone();
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    if (id === 4) { // matahari berputar cepat: 3 siklus siang dalam satu shot
      const cyc = sunCycleAt(f);
      const el = 0.30 + 0.42 * Math.abs(Math.sin(cyc * Math.PI));
      const azm = cyc * Math.PI * 2;
      sunDir.set(Math.sin(azm) * Math.cos(el), Math.sin(el), Math.cos(azm) * Math.cos(el) - 0.35).normalize();
      this.sun.intensity = L.sunI * (0.72 + 0.38 * Math.abs(Math.sin(cyc * Math.PI)));
      this.hemi.intensity = L.hemiI * (0.8 + 0.3 * Math.abs(Math.sin(cyc * Math.PI)));
    }
    if (id === 9) { // fajar -> gelap: matahari tenggelam, cahaya meredup memanjang
      const arc = dayArcAt(f);
      sunDir.y = THREE.MathUtils.lerp(sunDir.y, 0.10, arc);
      sunDir.normalize();
      this.sun.intensity = L.sunI * (1 - 0.55 * arc);
      this.hemi.intensity = L.hemiI * (1 - 0.38 * arc);
      this.sun.color.lerp(this.tmpC.set("#ff7a3c"), 0.45 * arc);
    }
    const Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    // ---- sky, fog, sun disc, clouds ----
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => { untone(h, su["c" + i].value); });
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color);
    this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden" || s.light === "dusk" || id === 4;
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    const cloudT = t * 1.5 + (id === 4 ? sunCycleAt(f) * 60 : 0); // shot 4: awan ikut berlari
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light === "day" ? "day" : s.light][i % 4];
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      m.position.set(Math.cos(a) * d + cloudT * 8 - 160, 120 + (i % 4) * 38 + 3 * Math.sin(t * 0.5 + i), Math.sin(a) * d);
    }
    // ---- story-driven set animation ----
    const iceK = id === 2 ? iceAt(f) : 0.55; // di luar shot 2 es sudah separuh cair (dunia menghangat)
    this.ice.forEach((m, i) => { m.scale.set(0.4 + 0.6 * iceK, iceK, 0.4 + 0.6 * iceK); m.position.y = 0.8 * iceK; m.visible = iceK > 0.08; });
    this.puddle.scale.setScalar(0.5 + (1 - iceK) * 1.6);
    const spr = id === 4 ? sproutAt(f) : id > 4 ? 1 : 0.001;
    this.sprouts.visible = id >= 3;
    this.sprouts.scale.set(1, Math.max(0.02, spr), 1);
    if (id === 5) {
      const bucket = Math.floor(cutAt(f) * 40);
      if (bucket !== this.lastCutBucket) { this.lastCutBucket = bucket; this.layoutWheat(cutAt(f)); }
    } else if (this.lastCutBucket !== 0 && id !== 9) { this.lastCutBucket = 0; this.layoutWheat(0); }
    // ternak: shot 6 digiring masuk; shot lain sudah di kandang (idle bob)
    const herd = id === 6 ? herdAt(f) : id > 6 ? 1 : 0;
    for (const a of this.animals) {
      const px = THREE.MathUtils.lerp(a.sx, a.ex, herd) + (herd > 0 && herd < 1 ? Math.sin(t * 2.1 + a.seed * 1.7) * 0.25 : Math.sin(t * 0.7 + a.seed) * 0.12);
      const pz = THREE.MathUtils.lerp(a.sz, a.ez, herd) + Math.sin(t * 1.3 + a.seed * 2.1) * 0.15;
      a.g.position.set(px, 0, pz);
      a.g.rotation.y = herd > 0 && herd < 1 ? Math.PI / 2 + Math.sin(t * 1.7 + a.seed) * 0.12 : Math.sin(t * 0.4 + a.seed) * 0.4;
      a.head.position.y = 0.82 + Math.sin(t * (herd > 0 && herd < 1 ? 5 : 1.4) + a.seed * 1.3) * 0.03;
    }
    // bibit padi bergoyang pelan (air + angin)
    this.seedlings.rotation.y = 0.004 * Math.sin(t * 0.9);
    // ---- cast ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = bertaniStage(id, t, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "day" ? "#ffffff" : "#ffcf9e";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set((p.mirror ? -sc2 : sc2) * (p.sx ?? 1), sc2 * (p.sy ?? 1), sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    noInkFallback(this.root);
    return focus;
  }
}
