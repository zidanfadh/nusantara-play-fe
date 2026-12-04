'use client';

/**
 * The character page's live preview (Phase 37): the chosen character in the previewed province's costume, idle with
 * blinking, turned by dragging. Loaded ONLY through next/dynamic with ssr: false from components/character/
 * CharacterPage.tsx, so three.js never reaches the page on the 2d tier or with reduced data (a still picture there).
 * The same lights and tone mapping as the villages (lib/jelajah/engine/village-light.ts), so colours match.
 */
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { DoubleSide, Group, NeutralToneMapping, PerspectiveCamera } from 'three';
import { PREVIEW_LIGHT_COLORS, villageLights } from '@/lib/jelajah/engine/village-light';
import type { Gender, SkinToneId } from '@/lib/character/types';
import { buildCharacter, type Character } from '@/lib/jelajah/three/character/build';
import { createAnimator } from '@/lib/jelajah/three/character/animator';
import { createBlobTexture } from '@/lib/jelajah/three/canvas-textures';

export interface CharacterPreview3DProps {
  province: string;
  gender: Gender;
  skinTone: SkinToneId;
  lite: boolean;
  reducedMotion: boolean;
}

/** Radians per pixel of horizontal drag. */
const DRAG_TURN = 0.012;
/** The view's resting turn (a three-quarter view like the design renders). */
const REST_YAW = -0.32;

function Model({ province, gender, skinTone, lite, reducedMotion, yaw }: CharacterPreview3DProps & { yaw: MutableRefObject<number> }) {
  const lights = useMemo(() => villageLights(PREVIEW_LIGHT_COLORS), []);
  const character = useMemo<Character>(
    () => buildCharacter({ province, gender, skinTone, lite, lights }),
    // The skin tone is applied below without a rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [province, gender, lite, lights],
  );
  useEffect(() => () => character.dispose(), [character]);
  useEffect(() => {
    character.setSkinTone(skinTone);
  }, [character, skinTone]);
  const animator = useMemo(() => createAnimator(character, { reducedMotion }), [character, reducedMotion]);
  const group = useRef<Group>(null);
  useFrame((_, dt) => {
    animator.update(0, 0, Math.min(dt, 0.1));
    if (group.current) group.current.rotation.y = yaw.current;
  });
  const blob = useMemo(() => createBlobTexture(), []);
  useEffect(() => () => blob.dispose(), [blob]);
  return (
    <>
      <group ref={group}>
        <primitive object={character.mesh} />
      </group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
        <planeGeometry args={[1.25, 0.9]} />
        <meshBasicMaterial color="#3b2a1a" alphaMap={blob} transparent opacity={0.35} depthWrite={false} side={DoubleSide} toneMapped={false} />
      </mesh>
    </>
  );
}

/** Frames the whole character (headwear included) in the canvas, whatever its aspect ratio (written in useFrame). */
function Framing() {
  const framed = useRef('');
  useFrame(({ camera, size }) => {
    const key = `${size.width}x${size.height}`;
    if (framed.current === key) return;
    framed.current = key;
    const cam = camera as PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const height = 2.45;
    const width = 1.5;
    const fov = 30;
    const t = Math.tan((fov * Math.PI) / 360);
    const dist = Math.max(height / 2 / t, width / 2 / (t * aspect));
    cam.fov = fov;
    cam.position.set(0, 1.18, dist * 1.04);
    cam.lookAt(0, 1.08, 0);
    cam.updateProjectionMatrix();
  });
  return null;
}

export default function CharacterPreview3D(props: CharacterPreview3DProps) {
  const lights = useMemo(() => villageLights(PREVIEW_LIGHT_COLORS), []);
  const yaw = useRef(REST_YAW);
  const drag = useRef<{ id: number; x: number; yaw: number } | null>(null);
  return (
    <div
      className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
      data-testid="character-preview-3d"
      onPointerDown={(e) => {
        drag.current = { id: e.pointerId, x: e.clientX, yaw: yaw.current };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d && d.id === e.pointerId) yaw.current = d.yaw + (e.clientX - d.x) * DRAG_TURN;
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      <Canvas
        dpr={[1, props.lite ? 1.5 : 2]}
        gl={{ antialias: !props.lite, alpha: true, powerPreference: 'default' }}
        camera={{ fov: 30, near: 0.1, far: 50, position: [0, 1.2, 6] }}
        onCreated={({ gl }) => {
          gl.toneMapping = NeutralToneMapping;
          gl.setClearColor(0x000000, 0);
        }}
        aria-hidden
      >
        <Framing />
        <ambientLight color={lights.ambient.color} intensity={lights.ambient.intensity} />
        <directionalLight color={lights.sun.color} position={[...lights.sun.position]} intensity={lights.sun.intensity} />
        <Model {...props} yaw={yaw} />
      </Canvas>
    </div>
  );
}
