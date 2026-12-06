/**
 * Seeded random numbers for Dapur Rasa (Phase 39): the same mulberry32 as gasing, egrang and congklak (one
 * implementation). The engine keeps the generator's STATE in the game state (`mulberry32Step`), so a game can be
 * cloned and replayed. Never Math.random or Date in the engine.
 */
export { createRng, mulberry32Step, type Rng } from '../gasing/random';
