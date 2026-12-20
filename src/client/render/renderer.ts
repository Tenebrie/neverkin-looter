import type { Content } from '../../sim/content.ts';
import type { Vec2 } from '../../sim/world.ts';

/** Everything the game needs from a renderer. Implementations only draw; they decide nothing. */
export interface Renderer {
  /** For diagnostics. */
  readonly name: string;
  render(view: View): void;
  /** The ground position under a window position, as of the last rendered view. */
  screenToGround(screen: Vec2): Vec2;
}

export type CreateRenderer = (host: HTMLElement, setup: RenderSetup) => Promise<Renderer>;

export interface RenderSetup {
  content: Content;
  /** How each actor kind looks, by the same keys as `Content.actors`. */
  looks: Readonly<Record<string, Look>>;
}

/** What to draw this frame. */
export interface View {
  /** Game time in seconds. Stands still while paused, and may jump. */
  time: number;
  /** The ground position the camera is centred on. */
  focus: Vec2;
  actors: readonly ActorView[];
  areas: readonly AreaView[];
  effects: readonly EffectView[];
}

/** From the brightest part of an effect to the darkest. */
export interface Palette {
  hot: number;
  main: number;
  deep: number;
}

export type EffectStyle =
  /** Gathering power during a wind-up. */
  | 'charge'
  /** Skills taking effect. */
  | 'slash'
  | 'claw'
  | 'throw'
  | 'nova'
  /** Explosions. */
  | 'fire'
  | 'void'
  /** Something flying from `origin` to `position`, where it lands when the effect ends. */
  | 'orb'
  /** Life flowing from `position` to `origin`. */
  | 'leech'
  /** Someone being hit, or dying. `facing` points away from the attacker. */
  | 'impact'
  | 'death';

/** Something that happens over a moment. How it looks is up to the renderer. */
export interface EffectView {
  /** The same from frame to frame, and never reused. */
  id: number;
  style: EffectStyle;
  palette: Palette;
  position: Vec2;
  origin?: Vec2;
  facing: number;
  radius: number;
  /** The full angle, in radians. */
  arc: number;
  /** From 0 to 1. */
  progress: number;
}

export interface ActorView {
  id: number;
  kind: string;
  position: Vec2;
  facing: number;
  /** From 0 (dead) to 1. */
  health?: number;
  /** How strongly it is lit up by a hit, from 0 to 1. */
  flash?: number;
}

/** A glowing slice of a circle on the ground. */
export interface AreaView {
  position: Vec2;
  facing: number;
  radius: number;
  /** The full angle, in radians. */
  arc: number;
  color: number;
  opacity: number;
}

/** How a skill looks. Parts that are left out aren't shown. */
export interface SkillLook {
  palette: Palette;
  /** Colour of its warnings, if not the main one. Red is taken by what can hurt us. */
  warning?: number;
  /** Outlines the skill's area on the ground while it winds up. */
  windup?: 'area';
  charge?: 'charge';
  cast?: 'slash' | 'claw' | 'throw' | 'nova';
  explosion?: 'fire' | 'void';
  /** Shown until a warned spot is hit. */
  flight?: 'orb';
  /** Shown while a warning follows someone. */
  link?: 'leech';
}

/** Renderer-neutral appearance. Colours are 0xrrggbb. */
export interface Look {
  color: number;
  height: number;
  light?: { color: number; intensity: number; range: number };
}
