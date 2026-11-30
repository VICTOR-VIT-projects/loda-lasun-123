'use client';

import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA } from '@react-three/postprocessing';
import { Lights, Venue } from './world/Venue';
import { Dust, PoiPins, RouteLine } from './world/PoiPins';
import { Player } from './world/Player';
import { Controller } from './Controller';
import { Hud } from './hud/Hud';
import { useStore, useTheme } from '@/lib/store';
import { Ghost } from './world/Ghost';
import { keys, lockPointer, player } from '@/lib/player';
import { EYE, SPAWN } from '@/lib/venue';

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  (window as unknown as Record<string, unknown>).__nm = { player, keys, store: useStore };
}

export default function Viewer() {
  const th = useTheme();
  return (
    <div
      className="stage"
      onClick={() => {
        const s = useStore.getState();
        if (s.started && !s.locked && s.overlay === 'none') lockPointer();
      }}
    >
      <Canvas camera={{ fov: 75, near: 0.05, far: 80, position: [SPAWN.x, EYE, SPAWN.z] }} dpr={[1, 2]}>
        <color key={`c${th.bg}`} attach="background" args={[th.bg]} />
        <fog key={`f${th.bg}`} attach="fog" args={[th.bg, 16, 48]} />
        <Lights />
        <Venue />
        <PoiPins />
        <RouteLine />
        <Dust />
        <Ghost />
        <Player />
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.5} luminanceThreshold={0.92} luminanceSmoothing={0.25} mipmapBlur />
          <SMAA />
        </EffectComposer>
      </Canvas>
      <Controller />
      <Hud />
    </div>
  );
}
