import type { Vec2 } from './world.ts';

/** Things that happened during a tick, for visuals and sound. Never needed to continue playing. */
export type SimEvent =
  | { type: 'skill'; actor: number; kind: string; skill: string; position: Vec2; facing: number }
  | { type: 'hit'; target: number; amount: number }
  | { type: 'death'; actor: number; kind: string; position: Vec2 };
