/**
 * Rumah adat builders (Phase 35): one module per style, registered here. `addRumahAdat` appends a house to the
 * village mesh builder at the detail level of the house (rumah utama or variant) and the tier (full or lite).
 * Only imported by lib/jelajah/three/* (three.js isolation).
 */
import type { VillageLights } from '@/lib/jelajah/engine/village-light';
import type { RumahAdatStyle } from '@/lib/jelajah/rumah-adat';
import type { HouseDef } from '@/lib/jelajah/scenes/types';
import type { Builder } from '../mesh-builder';
import { houseContext, type HouseContext } from './common';
import { addBelahBubung } from './belah-bubung';
import { addJoglo } from './joglo';
import { addKrongBade } from './krong-bade';
import { addRumahLimas } from './rumah-limas';

const BUILDERS: Partial<Record<RumahAdatStyle, (ctx: HouseContext) => void>> = {
  'krong-bade': addKrongBade,
  'rumah-limas': addRumahLimas,
  joglo: addJoglo,
  'belah-bubung': addBelahBubung,
};

export function addRumahAdat(b: Builder, h: HouseDef, lite: boolean, lights?: VillageLights) {
  const style = h.style as RumahAdatStyle;
  const build = BUILDERS[style];
  if (!build) throw new Error(`no builder for the house style ${style}`);
  build(houseContext(b, h, lite, lights));
}
