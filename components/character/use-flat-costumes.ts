'use client';

/**
 * Phase 41: React side of the per-province costume loading (lib/character/flat/costumes/index.ts). Starts loading the
 * given provinces' costumes and returns true once all have arrived. The server snapshot (also used while hydrating)
 * counts only costumes registered at import time (the dev gallery, tests), which the server has too, so the first
 * render matches the server's (the plain outfit while a costume is still loading) and the costume follows right after.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { costumeLoaded, costumePreset, loadFlatCostumes, subscribeFlatCostumes } from '@/lib/character/flat/svg';

export function useFlatCostumes(provinces: readonly string[]): boolean {
  const key = provinces.join('|');
  useEffect(() => {
    if (key) void loadFlatCostumes(key.split('|'));
  }, [key]);
  return useSyncExternalStore(
    subscribeFlatCostumes,
    () => !key || key.split('|').every(costumeLoaded),
    () => !key || key.split('|').every(costumePreset),
  );
}
