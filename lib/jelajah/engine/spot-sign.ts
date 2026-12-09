/**
 * The canvas signs of the further game spots (Phase 40): "Warung Dapur Rasa" on the warung's dark name board (Phase 39
 * had the board without text) and "Lapangan Galasin" on the court's board. Each sign is ONE mesh: a text plane in front
 * of its board and the same text on the back, turned half a turn (never mirrored), sharing one canvas texture; the
 * boards themselves are in the merged village mesh. Pure frames here (no three.js); lib/jelajah/three/spot-sign.ts
 * builds the planes.
 */
import { GAME_SPOT_TITLES } from '@/lib/games/links';
import type { PavilionDef } from '@/lib/jelajah/scenes/types';
import { VILLAGE_COURT } from './court';
import { ENGKLEK_SIGN_AT, VILLAGE_ENGKLEK } from './engklek-court';
import { WARUNG_STALL } from './warung';

export interface SpotSignFrame {
  /** The board's centre in the spot's local frame (metres). */
  lx: number;
  ly: number;
  lz: number;
  /** Lean back (radians, about local x). */
  tilt: number;
  width: number;
  height: number;
  /** The text planes' distance in front of / behind the board's centre. */
  front: number;
  back: number;
  text: string;
  /** `dark` = cream text on the dark-brown board (warung); `light` = like a stand sign (court). */
  look: 'dark' | 'light';
}

/** Canvas size of a sign texture (the plane's aspect ratio, 512 px wide). */
export function signCanvasSize(f: Pick<SpotSignFrame, 'width' | 'height'>): { width: number; height: number } {
  return { width: 512, height: Math.max(64, Math.round((512 * f.height) / f.width)) };
}

export function spotSignFrame(p: PavilionDef): SpotSignFrame | null {
  if (p.style === 'warung') {
    // the name board above the awning's back edge (village-geometry.ts addWarung): W·0.55 × 0.36 × 0.06, with an amber
    // stripe reaching 0.035 in front of / behind its centre; the text planes lie 0.04 from the centre on both sides,
    // 1 cm off the board and 5 mm off the stripe (Phase 44: the back one was at 0.032, 2 mm off the board)
    const z0 = -WARUNG_STALL.depth / 2 - WARUNG_STALL.overhangBack;
    return { lx: 0, ly: WARUNG_STALL.eaveBack + 0.32, lz: z0 + 0.25, tilt: 0, width: p.size * 0.55, height: 0.36, front: 0.04, back: 0.04, text: GAME_SPOT_TITLES['dapur-rasa']!, look: 'dark' };
  }
  if (p.style === 'lapangan') {
    const K = VILLAGE_COURT;
    // the board (village-geometry.ts addCourt): 0.06 thick, its centre 0.03 behind the post's frame
    return { lx: K.signAt.x, ly: K.sign.centerY, lz: K.signAt.z, tilt: K.sign.tilt, width: K.sign.width, height: K.sign.height, front: 0.004, back: 0.064, text: GAME_SPOT_TITLES.galasin!, look: 'light' };
  }
  if (p.style === 'engklek') {
    // Phase 41: the same board as the Galasin court's, in front of the engklek court's base line
    const S = VILLAGE_ENGKLEK.sign;
    return { lx: ENGKLEK_SIGN_AT.x, ly: S.centerY, lz: ENGKLEK_SIGN_AT.z, tilt: S.tilt, width: S.width, height: S.height, front: 0.004, back: 0.064, text: GAME_SPOT_TITLES.engklek!, look: 'light' };
  }
  return null;
}
