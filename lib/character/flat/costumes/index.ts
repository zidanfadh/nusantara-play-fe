/**
 * Flat 2D characters (Phase 38): the costume registry. One costume per province with a character
 * (lib/character/provinces.ts), after the design team's flat references; `plain` = the white T-shirt of the avatars.
 *
 * Phase 41: per-province loading. Only `plain` (the avatars' outfit, the fallback and the neutral placeholder) is in
 * the core; every province's costume is its own chunk, loaded on demand (`loadFlatCostume`). Until a costume has
 * arrived, `flatCostume(slug)` gives `plain` and `costumeLoaded(slug)` is false; characters built meanwhile are marked
 * `placeholder` (build.ts) and are rebuilt by the games / the SVG component when it arrives (`subscribeFlatCostumes`).
 * Tests and the dev gallery register every costume synchronously through `./all`.
 */
import { PLAIN } from './plain';
import type { FlatCostume } from './kit';

/** The provinces with a costume, each loaded on demand in its own chunk. */
export const FLAT_COSTUME_LOADERS: Readonly<Record<string, () => Promise<FlatCostume>>> = {
  aceh: () => import('./aceh').then((m) => m.ACEH),
  'sumatera-selatan': () => import('./sumatera-selatan').then((m) => m.SUMATERA_SELATAN),
  'kepulauan-riau': () => import('./kepulauan-riau').then((m) => m.KEPULAUAN_RIAU),
  'jawa-tengah': () => import('./jawa-tengah').then((m) => m.JAWA_TENGAH),
  'sulawesi-selatan': () => import('./sulawesi-selatan').then((m) => m.SULAWESI_SELATAN),
};

/** Every costume slug (plain first). */
export const FLAT_COSTUME_SLUGS: readonly string[] = ['plain', ...Object.keys(FLAT_COSTUME_LOADERS)];

const loaded = new Map<string, FlatCostume>([['plain', PLAIN]]);
/** Costumes registered synchronously at import time (`./all`): the same on the server and in the browser. */
const preset = new Set<string>(['plain']);
const pending = new Map<string, Promise<FlatCostume>>();
const listeners = new Set<() => void>();
let version = 0;

function changed(): void {
  version += 1;
  for (const l of [...listeners]) l();
}

/**
 * True when a character of this province can be built with its real costume now: the costume has arrived, or the slug
 * has no costume at all (it uses `plain`, the fallback, for good).
 */
export function costumeLoaded(province: string): boolean {
  return loaded.has(province) || !(province in FLAT_COSTUME_LOADERS);
}

/** The province's costume if it has arrived, else `plain` (the fallback and the placeholder). */
export function flatCostume(province: string): FlatCostume {
  return loaded.get(province) ?? PLAIN;
}

function store(province: string, costume: FlatCostume): void {
  if (loaded.get(province) === costume) return;
  loaded.set(province, costume);
  changed();
}

/** Registers a costume synchronously (`./all`: tests, the dev gallery). */
export function registerFlatCostume(province: string, costume: FlatCostume): void {
  preset.add(province);
  store(province, costume);
}

/**
 * True when the costume was registered synchronously at import time (or needs none): the server and the hydrating
 * browser agree on it, so React may render it in costume from the first pass (`useFlatCostumes`' server snapshot).
 */
export function costumePreset(province: string): boolean {
  return preset.has(province) || !(province in FLAT_COSTUME_LOADERS);
}

/** Loads a province's costume (once; later calls share the promise). Unknown slugs resolve to `plain`. */
export function loadFlatCostume(province: string): Promise<FlatCostume> {
  const have = loaded.get(province);
  if (have) return Promise.resolve(have);
  const load = FLAT_COSTUME_LOADERS[province];
  if (!load) return Promise.resolve(PLAIN);
  let p = pending.get(province);
  if (!p) {
    p = load().then(
      (c) => {
        pending.delete(province);
        store(province, c);
        return c;
      },
      (err: unknown) => {
        // a failed chunk (offline): forget it, so a later call tries again; the character keeps the plain outfit
        pending.delete(province);
        throw err;
      },
    );
    pending.set(province, p);
  }
  return p;
}

/** Loads several costumes; never rejects (a failed one stays `plain`). */
export async function loadFlatCostumes(provinces: readonly string[]): Promise<void> {
  await Promise.all([...new Set(provinces)].map((p) => loadFlatCostume(p).catch(() => PLAIN)));
}

/** Called whenever a costume arrives (React: `useSyncExternalStore`). */
export function subscribeFlatCostumes(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Increases by one with every costume that arrives. */
export function flatCostumesVersion(): number {
  return version;
}
