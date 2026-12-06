import React from "react";
import { Composition } from "remotion";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/bridge/Bridge";
import { PisaShort, PISA_FRAMES } from "./videos/pisa/Pisa";
import { KrakatauShort, KRAKATAU_FRAMES } from "./videos/krakatau/Krakatau";
import { BandungShort, BANDUNG_FRAMES } from "./videos/bandung/Bandung";
import { TitanicShort, TITANIC_FRAMES } from "./videos/titanic/Titanic";
import { PompeiiShort, POMPEII_FRAMES } from "./videos/pompeii/Pompeii";
import { MajapahitShort, MAJAPAHIT_FRAMES } from "./videos/majapahit/Majapahit";
import { BertaniShort, BERTANI_FRAMES } from "./videos/bertani/Bertani";
export const Root: React.FC = () => (
  <>
    <Composition id="BridgeShort" component={BridgeShort} durationInFrames={BRIDGE_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="PisaShort" component={PisaShort} durationInFrames={PISA_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="KrakatauShort" component={KrakatauShort} durationInFrames={KRAKATAU_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="BandungShort" component={BandungShort} durationInFrames={BANDUNG_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="TitanicShort" component={TitanicShort} durationInFrames={TITANIC_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="PompeiiShort" component={PompeiiShort} durationInFrames={POMPEII_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="MajapahitShort" component={MajapahitShort} durationInFrames={MAJAPAHIT_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="BertaniShort" component={BertaniShort} durationInFrames={BERTANI_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
