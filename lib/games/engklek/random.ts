/**
 * Seeded random numbers for Engklek (Phase 41): the same mulberry32 as the other games (one implementation). The engine
 * keeps the generator's STATE in the game state (`mulberry32Step`), so a game can be cloned and replayed. Never
 * Math.random or Date in the engine.
 */
export { createRng, gaussian, mulberry32Step, type Rng } from '../gasing/random';
