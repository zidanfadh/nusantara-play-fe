'use client';

/**
 * Walkable 3D province scene (Phase 11, tiers full and lite). Loaded ONLY through next/dynamic with
 * ssr: false from ProvinceExperience, so three.js never lands in other routes or in the 2d tier.
 *
 * Draw calls (full tier, Sumatera Selatan): 1 merged village mesh (ground, plaza, paths, banks,
 * houses, stands) + 1 water + 1 per Nature Kit model type (instanced, vertex colours) + 1 blob
 * shadows + 1 per stand sign (sprite) + the player (2 skinned meshes + 2 silhouette fills + 2 silhouette
 * edges + 1 blob). The plaza centrepiece is part of the merged mesh. No realtime shadows.
 *
 * Phase 12: framed follow camera (lib/jelajah/engine/camera.ts) with a short entry glide, a silhouette in
 * the site's primary colour with an edge, and cheap ambient life (water shimmer, palm sway, canoe bob) on
 * the full tier only, never with prefers-reduced-motion.
 *
 * Phase 34 (every side visible): roofs closed from below, a boundary planting all around (static, instanced per
 * sector and model so whole sectors are frustum-culled), the extended ground and distant hills (one merged mesh), a sky dome (one mesh, drawn only where
 * nothing else is) and a two-sided "Game segera hadir" board. None of it shows in the first view.
 *
 * Phase 34: the follow camera orbits the player (lib/jelajah/engine/orbit.ts: yaw 360°, clamped pitch, zoom; drag,
 * pinch, wheel, Q/E and comma/period, R), movement is relative to the camera's yaw. Yaw 0 + default pitch + zoom 1 is
 * exactly the Phase 12 view.
 *
 * Phase 36 (owner): the camera never moves by itself. No collision any more: only the user's input and the smooth
 * follow of the walking player move it, plus one height clamp (never below the ground, the terraces or a mountain;
 * lib/jelajah/engine/camera-volumes.ts). Whatever stands between the camera and the player fades in a soft dithered
 * circle around the player instead (lib/jelajah/engine/see-through.ts, lib/jelajah/three/see-through.ts: one shader
 * change on the shared village material, one uniform set per frame); inside a building's volume it covers the view.
 */
import { Suspense, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF, useProgress } from '@react-three/drei';
import {
  AddEquation,
  BackSide,
  CustomBlending,
  DoubleSide,
  Euler,
  GreaterDepth,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NeutralToneMapping,
  NotEqualStencilFunc,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Quaternion,
  ReplaceStencilOp,
  SkinnedMesh,
  SrcAlphaFactor,
  Sprite,
  SpriteMaterial,
  Vector3,
  type BufferGeometry,
  type Group,
  type Material,
  type Object3D,
  type PerspectiveCamera,
} from 'three';
import { canvasSettings } from '@/lib/jelajah/device-tier';
import { frameCamera, INTRO_SECONDS, introView, smoothDamp, spawnFramePoints, type DampState } from '@/lib/jelajah/engine/camera';
import { resolveMove, sceneColliders, STAND_SIZE } from '@/lib/jelajah/engine/collision';
import { BLOB_SHADOW_Y, CAMERA_NEAR } from '@/lib/jelajah/engine/depth-layers';
import {
  combineInput,
  headingOf,
  keyboardInput,
  keysToVector,
  MOVEMENT_CODES,
  turnTowards,
  ZERO_INPUT,
  type InputVector,
} from '@/lib/jelajah/engine/input';
import {
  approach,
  CAMERA_TARGET_HEIGHT,
  inputToWorldYaw,
  keyYawOf,
  orbitCameraPosition,
  orbitDistance,
  resetOrbit,
  RESET_VIEW_CODE,
  ROTATE_LEFT_CODES,
  ROTATE_RIGHT_CODES,
  stepOrbit,
  type OrbitState,
} from '@/lib/jelajah/engine/orbit';
import { OrbitGesture } from '@/lib/jelajah/engine/orbit-gesture';
import { cameraSolids, clampCameraHeight, insideSolid, occluderSolids, segmentBlocked, terrainSolids } from '@/lib/jelajah/engine/camera-volumes';
import { SEE_THROUGH } from '@/lib/jelajah/engine/see-through';
import { villageLights, type VillageLights } from '@/lib/jelajah/engine/village-light';
import type { CharacterChoice } from '@/lib/character/types';
import { buildCharacter, buildCharacterGeometry, type Character } from '@/lib/jelajah/three/character/build';
import { createAnimator } from '@/lib/jelajah/three/character/animator';
import { createSeeThrough, type SeeThrough } from '@/lib/jelajah/three/see-through';
import type { SceneProt } from '@/lib/jelajah/engine/scene-prot';
import { decorUnderGameSpot, nearestTarget } from '@/lib/jelajah/engine/pavilion';
import type { StandContent } from '@/lib/jelajah/engine/stands';
import type { DecorDef, NatureModel, SceneDefinition, Vec2 } from '@/lib/jelajah/scenes/types';
import { SIGN_CENTER_Y, SIGN_FADE, SIGN_HEIGHT, SIGN_WIDTH } from '@/lib/jelajah/engine/sign-text';
import { GAME_SOON_TITLE } from '@/lib/games/links';
import { createBlobTexture, createNoticeTexture, createSpotSignTexture, createSignTexture, type SignContent } from '@/lib/jelajah/three/canvas-textures';
import { bakeModel } from '@/lib/jelajah/three/model-bake';
import { buildVillageGeometry, buildWaterGeometry } from '@/lib/jelajah/three/village-geometry';
import { buildSkyGeometry, buildSurroundingsGeometry } from '@/lib/jelajah/three/surroundings';
import { buildGameSoonText } from '@/lib/jelajah/three/game-soon-text';
import { buildSpotSign } from '@/lib/jelajah/three/spot-sign';
import { spotSignFrame } from '@/lib/jelajah/engine/spot-sign';
import { boundaryDecor } from '@/lib/jelajah/engine/surroundings';
import { AutoFallbackProbe, StatsOverlay, StatsProbe, type DebugStats } from './StatsProbe';

const IS_DEV = process.env.NODE_ENV === 'development';
const DEFAULT_FOG = { near: 34, far: 80 } as const;
const WALK_SPEED = 4.2; // m/s at full input (Phase 37: the character runs at this speed)
const TURN_SPEED = 10; // rad/s
/** Camera follow smoothing (seconds, critically damped). */
const FOLLOW_SMOOTH_TIME = 0.16;
/** Phase 36: heights on the player (feet, chest, head; metres) checked for something between them and the camera. */
const SEE_SAMPLE_HEIGHTS = [0.3, 1.1, 1.9] as const;
/** Hidden-player silhouette: the site's primary colour (light theme --color-primary) and a light edge. */
const SILHOUETTE_COLOR = '#9E3C24';
const SILHOUETTE_OPACITY = 0.82;
const SILHOUETTE_EDGE_COLOR = '#FFF1DC';
/** Edge width in metres (view space). */
const SILHOUETTE_EDGE_WIDTH = 0.055;

export interface VillageScene3DProps {
  scene: SceneDefinition;
  tier: 'full' | 'lite';
  stands: readonly StandContent<SceneProt>[];
  /** Joystick input, written by the DOM joystick. */
  joystickRef: MutableRefObject<InputVector>;
  /** Phase 34: the orbit camera's state, shared with the page (reset button, hint). */
  orbitRef: MutableRefObject<OrbitState>;
  /** Phase 34: the camera's yaw changed (the reset button turns its compass icon so the needle keeps pointing north). */
  onViewYaw?: (yaw: number) => void;
  /** Phase 34: the user turned or zoomed the camera (drag, pinch, wheel or rotation keys). */
  onUserOrbit?: () => void;
  /** True while a panel is open: movement keys are ignored. */
  paused: boolean;
  onNearStand: (index: number | null) => void;
  /** Phase 17: the player is near a game spot (closer to it than to any stand); Phase 39: which one (index into
   * `gameSpots(scene)`), null when none. */
  onNearPavilion?: (spot: number | null) => void;
  /** E (or Enter on the canvas) pressed. */
  onInteract: () => void;
  onReady: () => void;
  /** prefers-reduced-motion: no entry glide and no ambient animation. */
  reducedMotion: boolean;
  /** ?debug=1: fps, draw calls, triangles, tier, pixel ratio and canvas size overlay (Phase 13). */
  debug: boolean;
  /** Set only while the tier is automatic: called once when the frame rate stays too low (Phase 13). */
  onAutoFallback?: (to: 'lite' | '2d') => void;
  /** Phase 37: the user's character (gender, skin tone); the costume follows the province. */
  character: CharacterChoice;
}

function signContent(content: StandContent<SceneProt>): SignContent {
  if (content.kind === 'prot') return { kind: 'prot', title: content.prot.nama };
  if (content.kind === 'board') return { kind: 'board', names: content.prots.map((p) => p.nama), total: content.prots.length };
  return { kind: 'empty' };
}

function markInstancesDirty(mesh: InstancedMesh) {
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Phase 34: the sky is only needed when the top of the view reaches above the horizon, or the ground there lies
 * beyond the far plane. Otherwise the ground covers every pixel (beyond the fog's end it has exactly the dome's
 * horizon colour), and drawing the dome would only cost time: a full-screen pass, measured at -10 % fps on phones.
 */
function skyNeeded(camera: PerspectiveCamera): boolean {
  // The camera's Euler is (-pitch, yaw, 0) in 'YXZ' order. A ray through the top edge of the view (corners included)
  // rises by `rise` per unit of depth; where it meets the ground its depth is height / -rise, the same along the edge.
  const pitch = -camera.rotation.x;
  const rise = -Math.sin(pitch) + Math.cos(pitch) * Math.tan((camera.fov * Math.PI) / 360);
  if (rise >= -1e-3) return true;
  return camera.position.y / -rise > camera.far * 0.97;
}

function setSkyVisible(mesh: Mesh, visible: boolean) {
  if (mesh.visible !== visible) mesh.visible = visible;
}

/** Phase 34: a sign's opacity (hidden when fully transparent). */
function fadeSprite(sprite: Sprite, opacity: number) {
  if (sprite.material.opacity !== opacity) sprite.material.opacity = opacity;
  sprite.visible = opacity > 0;
}

/** Instances whose transform is animated (palms sway, the canoe bobs). Plain numbers, set up once. */
interface AnimatedInstances {
  mesh: InstancedMesh;
  kind: 'palm' | 'canoe';
  items: { x: number; y: number; z: number; rotation: number; scale: number; phase: number }[];
}

/** Static village: merged procedural mesh, water, instanced Nature Kit models and blob shadows. */
function World({ scene, tier, animate, see }: { scene: SceneDefinition; tier: 'full' | 'lite'; animate: boolean; see: SeeThrough }) {
  const { scene: nature } = useGLTF(scene.assets.nature, false, true);

  // Phase 35: the lite tier builds the rumah adat houses with fewer ornament pieces (same silhouettes).
  const village = useMemo(() => buildVillageGeometry(scene, { lite: tier === 'lite' }), [scene, tier]);
  const surroundings = useMemo(() => buildSurroundingsGeometry(scene), [scene]);
  const water = useMemo(() => buildWaterGeometry(scene, tier === 'full'), [scene, tier]);
  // Phase 36: the ONE shared material of the village, the surroundings, the decor and the boundary is see-through
  // around the player.
  const material = useMemo(() => {
    const m = new MeshLambertMaterial({ vertexColors: true });
    see.apply(m);
    return m;
  }, [see]);
  // Phase 39: small collider-less decor under a warung's stall is left out (decorUnderGameSpot).
  const decor = useMemo(() => scene.decor.filter((d) => (tier === 'full' || !d.detail) && !decorUnderGameSpot(scene, d)), [scene, tier]);
  const waterRef = useRef<Mesh>(null);

  const { meshes: instanced, animated } = useMemo(() => {
    const byModel = new Map<NatureModel, DecorDef[]>();
    for (const d of decor) byModel.set(d.model, [...(byModel.get(d.model) ?? []), d]);
    const meshes: InstancedMesh[] = [];
    const animatedList: AnimatedInstances[] = [];
    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    for (const [model, items] of byModel) {
      const node = nature.getObjectByName(model);
      if (!node) continue;
      const geometry = bakeModel(node, scene.colors.materials);
      const mesh = new InstancedMesh(geometry, material, items.length);
      items.forEach((d, i) => {
        const s = scene.modelScale * (d.scale ?? 1);
        q.setFromAxisAngle(up, d.rotation ?? 0);
        mesh.setMatrixAt(i, m.compose(new Vector3(d.x, d.y ?? 0, d.z), q, new Vector3(s, s, s)));
      });
      mesh.computeBoundingSphere();
      mesh.name = model;
      meshes.push(mesh);
      const kind = model.startsWith('tree_palm') ? 'palm' : model === 'canoe' ? 'canoe' : null;
      if (kind) {
        animatedList.push({
          mesh,
          kind,
          items: items.map((d, i) => ({
            x: d.x,
            y: d.y ?? 0,
            z: d.z,
            rotation: d.rotation ?? 0,
            scale: scene.modelScale * (d.scale ?? 1),
            phase: (d.x * 0.37 + d.z * 0.61 + i) % (Math.PI * 2),
          })),
        });
      }
    }
    return { meshes, animated: animatedList };
  }, [nature, decor, scene, material]);

  // Ambient life (full tier, no reduced motion). Scratch objects are reused: no allocations per frame.
  const scratch = useMemo(
    () => ({ m: new Matrix4(), q: new Quaternion(), e: new Euler(), p: new Vector3(), s: new Vector3() }),
    [],
  );
  useFrame(({ clock }) => {
    if (!animate) return;
    const t = clock.elapsedTime;
    const w = waterRef.current;
    if (w) {
      (w.material as MeshLambertMaterial).color.setScalar(1 + 0.05 * Math.sin(t * 1.3));
      w.position.x = Math.sin(t * 0.21) * 0.9; // the streaks drift back and forth (the river is 160 m wide)
    }
    const { m, q, e, p, s } = scratch;
    for (const a of animated) {
      for (let i = 0; i < a.items.length; i += 1) {
        const d = a.items[i];
        if (a.kind === 'palm') {
          e.set(Math.sin(t * 0.8 + d.phase) * 0.035, d.rotation, Math.cos(t * 0.63 + d.phase) * 0.03);
          p.set(d.x, d.y, d.z);
        } else {
          e.set(Math.sin(t * 1.1 + d.phase) * 0.03, d.rotation, Math.sin(t * 1.4 + d.phase) * 0.05);
          p.set(d.x, d.y + Math.sin(t * 1.6 + d.phase) * 0.05, d.z);
        }
        q.setFromEuler(e);
        s.setScalar(d.scale);
        a.mesh.setMatrixAt(i, m.compose(p, q, s));
      }
      markInstancesDirty(a.mesh);
    }
  });

  // Blob shadows under houses, stands and the larger models.
  const blobs = useMemo(() => {
    const spots: { x: number; z: number; w: number; d: number; rot: number }[] = [];
    for (const h of scene.houses) spots.push({ x: h.x, z: h.z, w: h.width + 1.4, d: h.depth + 1.6, rot: h.rotation });
    for (const s of scene.stands) spots.push({ x: s.x, z: s.z, w: STAND_SIZE.width + 1, d: STAND_SIZE.depth + 1, rot: s.rotation });
    const c = scene.centrepiece;
    if (c) spots.push({ x: c.x, z: c.z, w: c.size + 2.2, d: c.size + 2.2, rot: c.rotation });
    for (const d of decor) {
      if (!/^tree_|bamboo|bushLarge|log_stack|rock_large/.test(d.model)) continue;
      const r = (d.model.startsWith('tree_') ? 1.6 : 1.1) * (d.scale ?? 1);
      spots.push({ x: d.x, z: d.z, w: r * 1.8, d: r * 1.8, rot: d.rotation ?? 0 });
    }
    const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const blobMaterial = new MeshBasicMaterial({
      color: '#3b2a1a',
      alphaMap: createBlobTexture(),
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const mesh = new InstancedMesh(geometry, blobMaterial, spots.length);
    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    spots.forEach((s, i) => {
      q.setFromAxisAngle(up, s.rot);
      mesh.setMatrixAt(i, m.compose(new Vector3(s.x, BLOB_SHADOW_Y, s.z), q, new Vector3(s.w, 1, s.d)));
    });
    mesh.renderOrder = 1;
    mesh.computeBoundingSphere();
    return mesh;
  }, [scene, decor]);

  useEffect(
    () => () => {
      village.dispose();
      surroundings.dispose();
      water?.dispose();
    },
    [village, surroundings, water],
  );
  useEffect(
    () => () => {
      for (const mesh of instanced) mesh.geometry.dispose();
    },
    [instanced],
  );
  useEffect(
    () => () => {
      blobs.geometry.dispose();
      const mat = blobs.material as MeshBasicMaterial;
      mat.alphaMap?.dispose();
      mat.dispose();
    },
    [blobs],
  );
  useEffect(() => () => material.dispose(), [material]);

  return (
    <>
      <mesh geometry={village} material={material} />
      <mesh geometry={surroundings} material={material} />
      {water && (
        <mesh ref={waterRef} geometry={water}>
          <meshLambertMaterial vertexColors />
        </mesh>
      )}
      {instanced.map((mesh) => (
        <primitive key={mesh.name} object={mesh} />
      ))}
      <primitive object={blobs} />
      <Boundary scene={scene} tier={tier} nature={nature} material={material} />
    </>
  );
}

/** Phase 34: the boundary planting is split into this many sectors around the plaza (frustum culling per sector). */
const BOUNDARY_SECTORS = 16;

/**
 * Phase 34: the boundary planting (lib/jelajah/engine/surroundings.ts `boundaryDecor`), static (no sway), in
 * BOUNDARY_SECTORS sectors around the plaza: one InstancedMesh per sector and model plus one blob-shadow InstancedMesh
 * per sector, each with its own bounding sphere, so three.js frustum culling skips every sector out of view (in the
 * first view all of them). The lite tier leaves out the outer row (`detail`).
 */
function Boundary({ scene, tier, nature, material }: { scene: SceneDefinition; tier: 'full' | 'lite'; nature: Object3D; material: Material }) {
  const items = useMemo(() => boundaryDecor(scene).filter((d) => tier === 'full' || !d.detail), [scene, tier]);
  const built = useMemo(() => {
    const geometries = new Map<NatureModel, BufferGeometry>();
    const groups = new Map<string, DecorDef[]>();
    const sectorOf = (d: DecorDef) => {
      const a = Math.atan2(d.x - scene.plaza.x, -(d.z - scene.plaza.z)) + 2 * Math.PI;
      return Math.floor((a % (2 * Math.PI)) / ((2 * Math.PI) / BOUNDARY_SECTORS));
    };
    for (const d of items) {
      const key = `${sectorOf(d)}|${d.model}`;
      groups.set(key, [...(groups.get(key) ?? []), d]);
    }
    const meshes: InstancedMesh[] = [];
    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    for (const [key, group] of groups) {
      const model = group[0].model;
      let geometry = geometries.get(model);
      if (!geometry) {
        const node = nature.getObjectByName(model);
        if (!node) continue;
        geometry = bakeModel(node, scene.colors.materials);
        geometries.set(model, geometry);
      }
      const mesh = new InstancedMesh(geometry, material, group.length);
      group.forEach((d, i) => {
        const sc = scene.modelScale * (d.scale ?? 1);
        q.setFromAxisAngle(up, d.rotation ?? 0);
        mesh.setMatrixAt(i, m.compose(new Vector3(d.x, d.y ?? 0, d.z), q, new Vector3(sc, sc, sc)));
      });
      mesh.computeBoundingSphere();
      mesh.name = `boundary-${key}`;
      meshes.push(mesh);
    }
    // Blob shadows under the trees and the large shrubs, one InstancedMesh per sector.
    const blobGeometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const blobMaterial = new MeshBasicMaterial({ color: '#3b2a1a', alphaMap: createBlobTexture(), transparent: true, opacity: 0.32, depthWrite: false });
    const bySector = new Map<number, DecorDef[]>();
    for (const d of items) {
      if (!/^tree_|bamboo|bushLarge/.test(d.model)) continue;
      const k = sectorOf(d);
      bySector.set(k, [...(bySector.get(k) ?? []), d]);
    }
    for (const [k, group] of bySector) {
      const mesh = new InstancedMesh(blobGeometry, blobMaterial, group.length);
      group.forEach((d, i) => {
        const r = (d.model.startsWith('tree_') ? 1.6 : 1.1) * (d.scale ?? 1) * 1.8;
        q.setFromAxisAngle(up, d.rotation ?? 0);
        mesh.setMatrixAt(i, m.compose(new Vector3(d.x, BLOB_SHADOW_Y, d.z), q, new Vector3(r, 1, r)));
      });
      mesh.renderOrder = 1;
      mesh.computeBoundingSphere();
      mesh.name = `boundary-blobs-${k}`;
      meshes.push(mesh);
    }
    return { meshes, geometries, blobGeometry, blobMaterial };
  }, [items, nature, material, scene]);
  useEffect(
    () => () => {
      for (const g of built.geometries.values()) g.dispose();
      built.blobGeometry.dispose();
      built.blobMaterial.alphaMap?.dispose();
      built.blobMaterial.dispose();
    },
    [built],
  );
  return (
    <>
      {built.meshes.map((mesh) => (
        <primitive key={mesh.name} object={mesh} />
      ))}
    </>
  );
}

/**
 * Phase 34: the sky dome, centred on the camera every frame, radius inside the far plane and beyond the fog's far end
 * (so fully fogged ground meets the dome's horizon colour without a seam). Unlit vertex colours, no fog, no depth
 * write, drawn after the opaque scene (render order 0.5), so only the pixels nothing else covers are shaded.
 */
function Sky({ scene, radius }: { scene: SceneDefinition; radius: number }) {
  const mesh = useMemo(() => {
    const m = new Mesh(buildSkyGeometry(scene, radius), new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
    m.renderOrder = 0.5;
    m.frustumCulled = false;
    m.name = 'sky';
    return m;
  }, [scene, radius]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    },
    [mesh],
  );
  useFrame(({ camera }) => {
    mesh.position.copy(camera.position);
    setSkyVisible(mesh, skyNeeded(camera as PerspectiveCamera));
  });
  return <primitive object={mesh} />;
}

/**
 * Phase 22: the text of the "Game segera hadir" board, one plane in front of the board (the post and the board's back
 * are in the merged village mesh). Facing the board's rotation, not the camera: it is a sign in the scene.
 */
function GameSoonBoard({ scene, see }: { scene: SceneDefinition; see: SeeThrough }) {
  const g = scene.gameSoon;
  const mesh = useMemo(() => {
    if (!g) return null;
    const material = new MeshBasicMaterial({ map: createNoticeTexture(GAME_SOON_TITLE), toneMapped: false });
    see.apply(material);
    return buildGameSoonText(g, material);
  }, [g, see]);
  useEffect(
    () => () => {
      if (!mesh) return;
      const plane = mesh.children[0] as Mesh;
      plane.geometry.dispose();
      const mat = plane.material as MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    },
    [mesh],
  );
  return mesh ? <primitive object={mesh} /> : null;
}

/**
 * Phase 40: the names on the further game spots' boards ("Warung Dapur Rasa", "Lapangan Galasin"): one two-sided text
 * plane per spot (one draw call each), facing the spot like a sign in the scene, see-through like the rest.
 */
function SpotSigns({ scene, see }: { scene: SceneDefinition; see: SeeThrough }) {
  const meshes = useMemo(
    () =>
      (scene.gameSpots ?? []).flatMap((p) => {
        const f = spotSignFrame(p);
        if (!f) return [];
        const material = new MeshBasicMaterial({ map: createSpotSignTexture(f), toneMapped: false });
        see.apply(material);
        const mesh = buildSpotSign(p, material);
        return mesh ? [mesh] : [];
      }),
    [scene, see],
  );
  useEffect(
    () => () => {
      for (const m of meshes) {
        m.geometry.dispose();
        const mat = m.material as MeshBasicMaterial;
        mat.map?.dispose();
        mat.dispose();
      }
    },
    [meshes],
  );
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}

/** One canvas-texture sprite per stand, above its roof. */
function Signs({ scene, stands }: { scene: SceneDefinition; stands: readonly StandContent<SceneProt>[] }) {
  const sprites = useMemo(
    () =>
      scene.stands.map((s, i) => {
        const content = stands[i] ?? { kind: 'empty' };
        const material = new SpriteMaterial({ map: createSignTexture(signContent(content)), transparent: true });
        const sprite = new Sprite(material);
        sprite.position.set(s.x, SIGN_CENTER_Y, s.z);
        sprite.scale.set(SIGN_WIDTH, SIGN_HEIGHT, 1);
        return sprite;
      }),
    [scene, stands],
  );
  useEffect(
    () => () => {
      for (const s of sprites) {
        s.material.map?.dispose();
        s.material.dispose();
      }
    },
    [sprites],
  );
  useFrame(({ camera }) => {
    for (const s of sprites) {
      const d = camera.position.distanceTo(s.position);
      const opacity = Math.min(1, Math.max(0, (d - SIGN_FADE.gone) / (SIGN_FADE.full - SIGN_FADE.gone)));
      fadeSprite(s, opacity);
    }
  });
  return (
    <>
      {sprites.map((s, i) => (
        <primitive key={i} object={s} />
      ))}
    </>
  );
}

/**
 * Phase 34: pointer and wheel input on the canvas → the orbit (lib/jelajah/engine/orbit-gesture.ts). The canvas is the
 * "empty space": the joystick, prompts and buttons are DOM overlays above it, so their pointers never get here. A drag
 * swallows the click that ends it; the right button rotates too (no context menu on the canvas).
 */
function useOrbitPointer(
  orbitRef: MutableRefObject<OrbitState>,
  baseDistance: number,
  onUserOrbit: (() => void) | undefined,
) {
  const gl = useThree((s) => s.gl);
  const latest = useRef({ baseDistance, onUserOrbit });
  useEffect(() => {
    latest.current = { baseDistance, onUserOrbit };
  });
  useEffect(() => {
    const el = gl.domElement;
    const gesture = new OrbitGesture(orbitRef.current, {
      height: () => el.clientHeight,
      baseDistance: () => latest.current.baseDistance,
      onUserOrbit: () => latest.current.onUserOrbit?.(),
    });
    let swallowClick = false;
    const toPointer = (e: PointerEvent) => ({ id: e.pointerId, x: e.clientX, y: e.clientY, button: e.button, pointerType: e.pointerType });
    const down = (e: PointerEvent) => {
      swallowClick = false;
      if (!gesture.down(toPointer(e))) return;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // the pointer is already gone
      }
    };
    const move = (e: PointerEvent) => gesture.move(toPointer(e));
    const up = (e: PointerEvent) => {
      if (gesture.up(e.pointerId)) swallowClick = true;
    };
    const click = (e: MouseEvent) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      gesture.wheel(e.deltaY * unit);
    };
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('click', click, true);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('contextmenu', menu);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('lostpointercapture', up);
      el.removeEventListener('click', click, true);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('contextmenu', menu);
    };
  }, [gl, orbitRef]);
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * Phase 34 test hook (development and `?debug=1` only, like `window.__nlConcept`): screenshots and recordings set the
 * camera view and the player's position directly.
 */
export interface VillageDebugHook {
  view: () => { yaw: number; pitch: number; zoom: number; distance: number };
  setView: (view: { yaw?: number; pitch?: number; zoom?: number }) => void;
  player: () => { x: number; z: number };
  teleport: (x: number, z: number) => void;
  /** Phase 36: whether the see-through is compiled in, its strength and whether the camera is inside a volume. */
  seeThrough: () => { active: boolean; strength: number; full: number };
  /** Phase 37: the character (costume, choice, triangles) and its last pose's gait weights and ground speed. */
  character: () => { province: string; gender: string; skinTone: number; triangles: number; speed: number; turnRate: number };
}

declare global {
  interface Window {
    __nlVillage?: VillageDebugHook;
  }
}

/** The player: model + animations, movement with colliders, orbit follow camera (Phase 34), proximity. */
function Player({
  scene,
  tier,
  joystickRef,
  orbitRef,
  onViewYaw,
  onUserOrbit,
  paused,
  onNearStand,
  onNearPavilion,
  onInteract,
  reducedMotion,
  debug,
  see,
  character: choice,
  lights,
}: { see: SeeThrough; lights: VillageLights } & Pick<
  VillageScene3DProps,
  | 'scene'
  | 'tier'
  | 'joystickRef'
  | 'orbitRef'
  | 'onViewYaw'
  | 'onUserOrbit'
  | 'paused'
  | 'onNearStand'
  | 'onNearPavilion'
  | 'onInteract'
  | 'reducedMotion'
  | 'debug'
  | 'character'
>) {
  // Phase 37: the procedural chibi character in this province's costume (lib/jelajah/three/character/), replacing the
  // Kenney model. Built here (a few ms), rebuilt only when the gender or the tier changes; a new skin tone recolours.
  const ch = useMemo<Character>(
    () => buildCharacter({ province: scene.slug, gender: choice.gender, skinTone: choice.skinTone, lite: tier === 'lite', lights }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scene.slug, choice.gender, tier, lights],
  );
  useEffect(() => () => ch.dispose(), [ch]);
  useEffect(() => {
    ch.setSkinTone(choice.skinTone);
  }, [ch, choice.skinTone]);
  const animator = useMemo(() => createAnimator(ch, { reducedMotion }), [ch, reducedMotion]);
  /** Ground speed and turn rate of the last frame (the animation's inputs, the debug hook). */
  const motion = useRef({ speed: 0, turnRate: 0 });
  const group = useRef<Group>(null);
  const blob = useRef<Group>(null);
  const size = useThree((s) => s.size);
  const colliders = useMemo(() => sceneColliders(scene, tier === 'full'), [scene, tier]);
  // Phase 36: the volumes only tell when the camera is inside a building (the see-through then covers the view); the
  // terrain gives the camera's height clamp. Neither moves the camera otherwise.
  const solids = useMemo(() => cameraSolids(scene, tier === 'full'), [scene, tier]);
  const terrain = useMemo(() => terrainSolids(scene), [scene]);
  // Phase 36: what can stand between the camera and the player (solids, tree canopies, the boundary planting of this
  // tier): the see-through is compiled in only while one of them does.
  const occluders = useMemo(
    () => occluderSolids(scene, tier === 'full', boundaryDecor(scene).filter((d) => tier === 'full' || !d.detail)),
    [scene, tier],
  );
  /**
   * Phase 36: see-through state: the share of the view it covers (0 = the circle, 1 = all), its strength (ramps in and
   * out), the warm-up frames (both shader programs are compiled while the village loads), a scratch vector.
   */
  const seeState = useRef({ full: 0, strength: 0, warmup: 3, chest: new Vector3() });
  const state = useRef({
    pos: [scene.spawn.x, scene.spawn.z] as Vec2,
    heading: scene.spawn.rotation,
    moving: false,
    near: null as number | null,
    nearPavilion: null as number | null,
    snapped: false,
  });
  const keys = useRef(new Set<string>());
  /** Shift held: the keyboard runs (Phase 38; the keys walk otherwise, lib/jelajah/engine/input.ts keyboardInput). */
  const shift = useRef(false);
  /** Phase 34: held camera rotation keys (Q/E, comma/period). */
  const rotateKeys = useRef(new Set<string>());
  const latest = useRef({ paused, onNearStand, onNearPavilion, onInteract, onUserOrbit, onViewYaw });
  useEffect(() => {
    latest.current = { paused, onNearStand, onNearPavilion, onInteract, onUserOrbit, onViewYaw };
  });
  const blobTexture = useMemo(() => createBlobTexture(), []);
  useEffect(() => () => blobTexture.dispose(), [blobTexture]);

  useEffect(() => {
    const skinned: SkinnedMesh[] = [ch.mesh];
    // Silhouette where the player is hidden behind a roof or a house (Phase 11, restyled in Phase 12):
    // copies of each skinned mesh (sharing the skeleton) that draw only where they are BEHIND the depth
    // buffer. Order in the opaque pass: scene (0) → fill (1) → edge (1.5) → player (2), so both are
    // tested against the scene only, never against the player's own body.
    // - Fill: the site's primary colour at a fixed opacity. It stays in the opaque pass (transparent:
    //   false) but blends through CustomBlending; the stencil makes every pixel blend only once, so
    //   overlapping body parts do not get darker.
    // - Edge: the same mesh pushed out along its normals (view space), drawn only outside the fill
    //   (stencil), as a light outline around the shape.
    const fill = new MeshBasicMaterial({
      color: SILHOUETTE_COLOR,
      opacity: SILHOUETTE_OPACITY,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      depthWrite: false,
      depthFunc: GreaterDepth,
      toneMapped: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: NotEqualStencilFunc,
      stencilZPass: ReplaceStencilOp,
    });
    const edge = new MeshBasicMaterial({
      color: SILHOUETTE_EDGE_COLOR,
      side: BackSide,
      depthWrite: false,
      depthFunc: GreaterDepth,
      toneMapped: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: NotEqualStencilFunc,
      stencilZPass: ReplaceStencilOp,
    });
    edge.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        mvPosition.xyz += normalize( normalMatrix * objectNormal ) * ${SILHOUETTE_EDGE_WIDTH.toFixed(3)};
        gl_Position = projectionMatrix * mvPosition;`,
      );
    };
    // Phase 37: the two silhouette copies draw the LITE build of the same character (same bones, same silhouette, about
    // 40 % of the triangles): skinning the full character three times cost frame time in the A/B.
    const silhouetteGeometry =
      tier === 'lite'
        ? null
        : buildCharacterGeometry({ province: scene.slug, gender: choice.gender, skinTone: choice.skinTone, lite: true, lights }).geometry;
    const copies = skinned.flatMap((mesh) => {
      mesh.renderOrder = 2;
      return [
        [fill, 1],
        [edge, 1.5],
      ].map(([material, order]) => {
        const copy = new SkinnedMesh(silhouetteGeometry ?? mesh.geometry, material as MeshBasicMaterial);
        copy.bind(mesh.skeleton, mesh.bindMatrix);
        copy.frustumCulled = false;
        copy.renderOrder = order as number;
        mesh.parent?.add(copy);
        return copy;
      });
    });
    return () => {
      silhouetteGeometry?.dispose();
      for (const c of copies) c.removeFromParent();
      fill.dispose();
      edge.dispose();
    };
  }, [ch, tier, scene.slug, choice.gender, choice.skinTone, lights]);

  useEffect(() => {
    const pressed = keys.current;
    const rotating = rotateKeys.current;
    const onDown = (e: KeyboardEvent) => {
      shift.current = e.shiftKey;
      if (isEditable(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (MOVEMENT_CODES.has(e.code)) {
        if (latest.current.paused) return;
        pressed.add(e.code);
        if (e.code.startsWith('Arrow')) e.preventDefault(); // no page scroll while walking
        return;
      }
      if (latest.current.paused) return;
      const nearTarget = state.current.near !== null || state.current.nearPavilion !== null;
      const onCanvas = e.target === document.body || e.target instanceof HTMLCanvasElement;
      // E (owner decision, Phase 34): interacts while a "Lihat" / "Main ..." prompt is shown, otherwise it turns the
      // camera like Q. A turn started with E stays a turn (key repeats never interact).
      if (e.code === 'KeyE' && !e.repeat && nearTarget && !rotating.has('KeyE')) {
        e.preventDefault();
        latest.current.onInteract();
        return;
      }
      if (e.code === 'Enter' && onCanvas && nearTarget) {
        e.preventDefault();
        latest.current.onInteract();
        return;
      }
      if (ROTATE_LEFT_CODES.has(e.code) || ROTATE_RIGHT_CODES.has(e.code)) {
        if (!e.repeat && !rotating.has(e.code)) latest.current.onUserOrbit?.();
        rotating.add(e.code);
        return;
      }
      if (e.code === RESET_VIEW_CODE && !e.repeat) resetOrbit(orbitRef.current);
    };
    const onUp = (e: KeyboardEvent) => {
      shift.current = e.shiftKey;
      pressed.delete(e.code);
      rotating.delete(e.code);
    };
    const clear = () => {
      shift.current = false;
      pressed.clear();
      rotating.clear();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', clear);
    };
  }, [orbitRef]);

  useEffect(() => {
    if (!paused) return;
    keys.current.clear();
    rotateKeys.current.clear();
  }, [paused]);

  // Framing: the player in the lower third, the two nearest stands and every sign on screen at the spawn
  // point; closer camera and wider field of view on portrait phones (lib/jelajah/engine/camera.ts).
  const framePoints = useMemo(() => spawnFramePoints(scene), [scene]);
  const frame = useMemo(
    () => frameCamera(size.width / Math.max(1, size.height), framePoints),
    [size.width, size.height, framePoints],
  );
  useOrbitPointer(orbitRef, frame.distance, onUserOrbit);

  useEffect(() => {
    if (!IS_DEV && !debug) return;
    const o = orbitRef.current;
    window.__nlVillage = {
      view: () => ({ ...o.current, distance: orbitDistance(frame.distance, o.current.zoom) }),
      setView: (v) => {
        o.target = { ...o.target, ...v };
        o.current = { ...o.target };
        o.touched = true;
      },
      player: () => ({ x: state.current.pos[0], z: state.current.pos[1] }),
      teleport: (x, z) => {
        state.current.pos = resolveMove([x, z], [0, 0], colliders, scene.walkable);
        state.current.snapped = false;
      },
      seeThrough: () => ({ active: see.active, strength: seeState.current.strength, full: seeState.current.full }),
      character: () => ({ province: scene.slug, gender: choice.gender, skinTone: choice.skinTone, triangles: ch.triangles, ...motion.current }),
    };
    return () => {
      delete window.__nlVillage;
    };
  }, [debug, orbitRef, frame.distance, colliders, scene.walkable, see, scene.slug, choice, ch]);

  // Entry glide from a higher view (full tier only, never with reduced motion); any input skips it.
  const intro = useRef({ active: tier === 'full' && !reducedMotion, elapsed: 0 });
  useEffect(() => {
    if (!intro.current.active) return;
    const skip = () => {
      intro.current.active = false;
    };
    const events = ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, skip, { passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, skip);
    };
  }, []);
  const follow = useRef<{ x: DampState; z: DampState }>({ x: { value: 0, velocity: 0 }, z: { value: 0, velocity: 0 } });
  /** Last yaw reported to the page, so the compass icon is only touched when the yaw changes. */
  const reportedYaw = useRef<number | null>(null);

  useFrame((three, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const cam = three.camera as PerspectiveCamera;
    if (cam.fov !== frame.fov) {
      cam.fov = frame.fov;
      cam.updateProjectionMatrix();
    }
    const s = state.current;
    // Phase 34: the orbit (held rotation keys, then damping towards the view the input asks for).
    const orbit = orbitRef.current;
    orbit.keyYaw = latest.current.paused ? 0 : keyYawOf(rotateKeys.current);
    stepOrbit(orbit, dt, reducedMotion);
    const view = orbit.current;
    const keyInput = keyboardInput(keysToVector(keys.current), shift.current);
    const input = latest.current.paused ? ZERO_INPUT : combineInput(keyInput, joystickRef.current);
    const strength = Math.hypot(input.x, input.y);
    const moving = strength > 0.02;
    const before = s.pos;
    const headingBefore = s.heading;
    if (moving) {
      // Relative to the camera: "forward" is where the camera looks.
      const [dx, dz] = inputToWorldYaw(input, view.yaw);
      const step = WALK_SPEED * strength * dt;
      s.pos = resolveMove(s.pos, [(dx / strength) * step, (dz / strength) * step], colliders, scene.walkable);
      s.heading = turnTowards(s.heading, headingOf(dx, dz), TURN_SPEED * dt);
    }
    s.moving = moving;
    // Phase 37: the animation follows the ground speed the player really moved (sliding along a wall is slower) and
    // the turn rate (it leans into turns).
    const m = motion.current;
    m.speed = dt > 0 ? Math.hypot(s.pos[0] - before[0], s.pos[1] - before[1]) / dt : 0;
    let dh = s.heading - headingBefore;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    m.turnRate = dt > 0 ? dh / dt : 0;
    animator.update(m.speed, m.turnRate, dt);

    const g = group.current;
    if (g) {
      g.position.set(s.pos[0], 0, s.pos[1]);
      g.rotation.y = s.heading;
    }
    blob.current?.position.set(s.pos[0], BLOB_SHADOW_Y, s.pos[1]);

    // Camera: a critically damped focus point (no jitter at low frame rates), orbited by the view's yaw, pitch and
    // distance (Phase 34).
    const f = follow.current;
    if (!s.snapped) {
      f.x.value = s.pos[0];
      f.z.value = s.pos[1];
      s.snapped = true;
    } else {
      smoothDamp(f.x, s.pos[0], FOLLOW_SMOOTH_TIME, dt);
      smoothDamp(f.z, s.pos[1], FOLLOW_SMOOTH_TIME, dt);
    }
    let pitch = view.pitch;
    let distance = orbitDistance(frame.distance, view.zoom);
    const i = intro.current;
    if (i.active) {
      if (moving || orbit.touched) i.active = false;
      else {
        i.elapsed += dt;
        const pose = introView(frame, i.elapsed);
        pitch = pose.pitch;
        distance = pose.distance;
        if (pose.done) i.active = false;
      }
    }
    // Phase 36: the camera stands exactly where the orbit puts it (no collision); only its height is clamped to the
    // ground and the terrain. What stands in front of the player is made see-through instead.
    const feet = [f.x.value, f.z.value] as const;
    const p = clampCameraHeight(orbitCameraPosition(feet, view.yaw, pitch, distance, frame.fov), terrain);
    cam.position.set(p.x, p.y, p.z);
    cam.rotation.set(-pitch, view.yaw, 0, 'YXZ');
    const see3 = seeState.current;
    const inside = insideSolid(p, solids);
    const fullTarget = inside ? 1 : 0;
    see3.full = reducedMotion ? fullTarget : approach(see3.full, fullTarget, SEE_THROUGH.insideTime, dt);
    // Anything between the camera and the player's feet, chest or head (volumes grown by a margin, so the fade is in
    // place before the player is covered)?
    let blocked = inside;
    for (const y of SEE_SAMPLE_HEIGHTS) {
      if (blocked) break;
      blocked = segmentBlocked(p, { x: s.pos[0], y, z: s.pos[1] }, occluders);
    }
    const strengthTarget = blocked ? 1 : 0;
    see3.strength = reducedMotion ? strengthTarget : approach(see3.strength, strengthTarget, SEE_THROUGH.rampTime, dt);
    if (see3.warmup > 0) {
      // Compile both programs during the first frames (the loading screen covers them), so switching never stalls.
      see.setActive(see3.warmup % 2 === 1);
      see3.warmup -= 1;
    } else {
      see.setActive(see3.strength > 1e-3);
    }
    see3.chest.set(s.pos[0], CAMERA_TARGET_HEIGHT, s.pos[1]);
    see.update(cam, see3.chest, 0, see3.full, see3.strength);
    if (reportedYaw.current !== view.yaw) {
      reportedYaw.current = view.yaw;
      latest.current.onViewYaw?.(view.yaw);
    }

    const target = nearestTarget(s.pos, scene);
    if (target.stand !== s.near) {
      s.near = target.stand;
      latest.current.onNearStand(target.stand);
    }
    if (target.spot !== s.nearPavilion) {
      s.nearPavilion = target.spot;
      latest.current.onNearPavilion?.(target.spot);
    }
  });

  return (
    <>
      <group ref={group}>
        <primitive object={ch.mesh} />
      </group>
      <group ref={blob}>
        <mesh rotation-x={-Math.PI / 2} renderOrder={2}>
          <planeGeometry args={[1.3, 1.3]} />
          <meshBasicMaterial color="#2e2014" alphaMap={blobTexture} transparent opacity={0.45} depthWrite={false} side={DoubleSide} />
        </mesh>
      </group>
    </>
  );
}

function ReadySignal({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
}

/** Loading screen with the progress of the asset downloads (drei useProgress). */
function LoadingScreen({ ready }: { ready: boolean }) {
  const { progress } = useProgress();
  if (ready) return null;
  const pct = Math.round(progress);
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/90 text-foreground">
      <p className="text-sm font-medium">Memuat desa…</p>
      <div
        className="h-2 w-48 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Memuat aset 3D"
      >
        <div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-muted-foreground">{pct}%</p>
    </div>
  );
}

export default function VillageScene3D(props: VillageScene3DProps) {
  const { scene, tier } = props;
  const settings = canvasSettings(tier);
  // Phase 22: per-scene fog (default the Phase 11 34 to 80 m); the far plane stays 140 m unless the fog reaches further.
  const fog = scene.fog ?? DEFAULT_FOG;
  const cameraFar = Math.max(140, fog.far + 30);
  const [ready, setReady] = useState(false);
  const lights = useMemo(() => villageLights(scene.colors), [scene]);
  // Start the download at once. Phase 37: the player is built in code (no player.glb any more).
  useState(() => {
    useGLTF.preload(scene.assets.nature, false, true);
    return true;
  });
  const [stats, setStats] = useState<DebugStats | null>(null);
  // Phase 36: the see-through's one shared uniform set (the materials read it, the player writes it every frame).
  const [see] = useState(createSeeThrough);
  const { onReady, onAutoFallback } = props;
  const showStats = IS_DEV || props.debug;
  const handleReady = useMemo(
    () => () => {
      setReady(true);
      onReady();
    },
    [onReady],
  );

  return (
    <div className="absolute inset-0 touch-none">
      <Canvas
        key={tier}
        dpr={settings.dpr}
        gl={{ antialias: settings.antialias, powerPreference: 'default', stencil: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = NeutralToneMapping;
        }}
        camera={{ fov: 50, near: CAMERA_NEAR, far: cameraFar, position: [0, 10, 25] }}
        aria-label={`Desa virtual 3D ${scene.nama}`}
        role="img"
        tabIndex={0}
      >
        <color attach="background" args={[scene.colors.background]} />
        <fog attach="fog" args={[scene.colors.background, fog.near, fog.far]} />
        {/* Phase 37: neutral, brighter lights and the Neutral tone mapping (lib/jelajah/engine/village-light.ts). */}
        <ambientLight color={lights.ambient.color} intensity={lights.ambient.intensity} />
        <directionalLight color={lights.sun.color} position={[...lights.sun.position]} intensity={lights.sun.intensity} />
        <Suspense fallback={null}>
          <Sky scene={scene} radius={cameraFar * 0.9} />
          <World scene={scene} tier={tier} animate={tier === 'full' && !props.reducedMotion} see={see} />
          <Signs scene={scene} stands={props.stands} />
          <GameSoonBoard scene={scene} see={see} />
          <SpotSigns scene={scene} see={see} />
          <Player
            see={see}
            lights={lights}
            character={props.character}
            scene={scene}
            tier={tier}
            joystickRef={props.joystickRef}
            orbitRef={props.orbitRef}
            onViewYaw={props.onViewYaw}
            onUserOrbit={props.onUserOrbit}
            paused={props.paused}
            onNearStand={props.onNearStand}
            onNearPavilion={props.onNearPavilion}
            onInteract={props.onInteract}
            reducedMotion={props.reducedMotion}
            debug={props.debug}
          />
          <ReadySignal onReady={handleReady} />
          {onAutoFallback && (
            // Mounted with the scene (assets loaded); measures after the entry glide.
            <AutoFallbackProbe
              tier={tier}
              startAfterMs={tier === 'full' && !props.reducedMotion ? INTRO_SECONDS * 1000 : 0}
              onFallback={(to) => to !== 'full' && onAutoFallback(to)}
            />
          )}
        </Suspense>
        {showStats && <StatsProbe onStats={setStats} />}
      </Canvas>
      <LoadingScreen ready={ready} />
      {props.debug && stats && <StatsOverlay stats={stats} tier={tier} className="right-3 top-1/2 -translate-y-1/2" />}
    </div>
  );
}
