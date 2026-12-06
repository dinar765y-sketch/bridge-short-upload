// "PETANI PERTAMA" (#13, NASKAH-13-BERTANI.md): awal mula bertani — pemburu
// kelaparan, gandum liar, tabur biji pertama, panen, ternak, sawah Yangtze,
// desa pertama, harga peradaban. Flat toon characters (kit R5) in a 3D toon
// world, same look as Pompeii/Titanic. One three.js world (world.ts) posed
// per frame from the story timeline (story.ts).
// Post chain (same as TitanicShort): InkPass -> lens blur (cInf 0 di SEMUA
// shot — naskah mewajibkan blur/DOF mati) -> bloom + NEUTRAL tone mapping +
// colour grade, MSAA 4. Plakat adalah diegetik (di dunia 3D, world.ts).
// Caption Bahasa Indonesia dirender sebagai overlay DOM dari naskah
// (story.ts VO + captionAt): potongan 4-6 kata, putih tebal outline hitam,
// pita 65-72% tinggi frame, SEMUA kata VO tercaption, bilangan tetap digit.
// Watermark "INK THE ARCHIVE" top-right setiap frame.
import React, { useEffect, useMemo, useState, type ReactElement } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { BertaniWorld, loadKit } from "./world";
import { InkPass, noInkFallback } from "../bridge/ink";
import { LensBlur, GrainEffect } from "../bridge/lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "../bridge/grade";
import { Kit } from "../bridge/build";
import { TOTAL, SHOTS, layersAt, dofAt, captionAt } from "./story";

export const BERTANI_FRAMES = TOTAL;

type PostToggles = { ink: boolean; lens: boolean; pre: boolean; bloom: boolean; grade: boolean; grain: boolean };
const toggles = (): PostToggles => ({ ink: true, lens: true, pre: true, bloom: true, grade: true, grain: false, ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}) });

const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const useKit = () => {
  const [kit, setKit] = useState<Kit | null>(null);
  const [handle] = useState(() => delayRender("bertani kit"));
  useEffect(() => { loadKit().then((k) => { setKit(k); continueRender(handle); }); }, [handle]);
  return kit;
};

const Inner: React.FC<{ id: number; kit: Kit }> = ({ id, kit }) => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const world = useMemo(() => new BertaniWorld(kit), [kit]);
  const target = useMemo(() => new THREE.Vector3(), []);
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
    grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }),
  }), [camera, scene]);
  const post = useMemo(() => {
    const effects: ReactElement[] = [];
    if (on.ink) effects.push(<primitive key="ink" object={fx.ink} dispose={null} />);
    if (on.lens && on.pre) effects.push(<primitive key="pre" object={fx.lens.pre} dispose={null} />);
    if (on.lens) effects.push(<primitive key="lens" object={fx.lens.main} dispose={null} />);
    if (on.bloom) effects.push(<primitive key="bloom" object={fx.bloom} dispose={null} />);
    effects.push(<primitive key="tone" object={fx.tone} dispose={null} />);
    if (on.grade) effects.push(<primitive key="grade" object={fx.grade} dispose={null} />);
    if (on.grain) effects.push(<primitive key="grain" object={fx.grain} dispose={null} />);
    return <EffectComposer multisampling={4}>{effects}</EffectComposer>;
  }, [fx, on]);
  const cam = camera as THREE.PerspectiveCamera;
  target.copy(world.update(id, f, cam, scene));
  noInkFallback(world.root);
  const d = dofAt(f);
  cam.getWorldDirection(fwd);
  if (d.focus) fpt.set(...d.focus(f)); else fpt.copy(target);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf; // selalu 0 di Bertani: DOF mati (catatan produksi naskah)
  gradeFor(fx.grade, SHOTS[id - 1].light);
  fx.grain.seed = f;
  return (
    <>
      <primitive object={world.root} dispose={null} />
      {post}
    </>
  );
};

const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
const ShotView: React.FC<{ id: number; kit: Kit; alpha: number }> = ({ id, kit, alpha }) => (
  <AbsoluteFill style={{ opacity: alpha }}>
    <ThreeCanvas width={1080} height={1920} {...(dprOverride() ? { dpr: dprOverride() } : {})} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 40, near: 0.2, far: 1500 }}>
      <Inner id={id} kit={kit} />
    </ThreeCanvas>
  </AbsoluteFill>
);

const OUTLINE = "-3px -3px 0 #000, 3px -3px 0 #000, -3px 3px 0 #000, 3px 3px 0 #000, 0 -4px 0 #000, 0 4px 0 #000, -4px 0 0 #000, 4px 0 0 #000";
export const BertaniShort: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  if (!kit) return null;
  const cap = captionAt(f);
  return (
    <AbsoluteFill style={{ background: "#1a140d" }}>
      {layersAt(f).map((l, i) => <ShotView key={i ? "over" : "base"} id={l.id} kit={kit} alpha={l.alpha} />)}
      {/* caption: pita 65-72% tinggi frame, putih tebal outline hitam, 4-6 kata */}
      <div style={{
        position: "absolute", left: 0, right: 0, top: "65.5%", zIndex: 10, pointerEvents: "none",
        display: "flex", justifyContent: "center",
      }}>
        <div style={{
          maxWidth: "88%", textAlign: "center", color: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif", fontSize: 54, fontWeight: 800,
          lineHeight: 1.28, textShadow: OUTLINE,
        }}>{cap.text}</div>
      </div>
      {/* watermark: kecil, putih semi-transparan, setiap frame, kanan atas */}
      <div style={{
        position: "absolute", top: 44, right: 44, zIndex: 10, pointerEvents: "none",
        color: "rgba(255,255,255,0.55)", fontFamily: "Arial, Helvetica, sans-serif",
        fontSize: 26, fontWeight: 700, letterSpacing: 4,
      }}>INK THE ARCHIVE</div>
    </AbsoluteFill>
  );
};
