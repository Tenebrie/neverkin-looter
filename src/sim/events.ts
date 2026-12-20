import type { Area } from './area.ts';
import type { Vec2 } from './world.ts';

/** Things that happened during a tick. */
export type SimEvent =
  | { type: 'skill'; actor: number; kind: string; skill: string; position: Vec2; facing: number }
  /** An attack landed near a player, who now has to say where they were. See `Verdict`. */
  | {
      type: 'incoming';
      hitId: number;
      source: number;
      target: number;
      amount: number;
      area: Area;
    }
  | {
      type: 'hit';
      source: number;
      target: number;
      amount: number;
      /** Set if the target was asked first. */
      hitId?: number;
    }
  | {
      type: 'explosion';
      source: number;
      kind: string;
      /** The skill behind it, so each can have its own look. */
      skill?: string;
      position: Vec2;
      radius: number;
    }
  /** Something will happen here soon, unless the ability is cancelled. */
  | {
      type: 'telegraph';
      source: number;
      kind: string;
      /** The skill behind it, so each can have its own look. */
      skill?: string;
      /** Tells the abilities of one source apart. */
      ability: number;
      position: Vec2;
      /** An actor to move along with. */
      follow?: number;
      radius: number;
      seconds: number;
    }
  | { type: 'cancel'; source: number; ability: number }
  | { type: 'death'; actor: number; kind: string; position: Vec2 };
