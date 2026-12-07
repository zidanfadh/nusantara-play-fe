/**
 * Seeded random numbers for Lagu Daerah (Phase 42): the same mulberry32 as the other games (one implementation). Only
 * the simulated player uses them; the engine itself has no randomness.
 */
export { createRng, gaussian, mulberry32Step, type Rng } from '../gasing/random';
