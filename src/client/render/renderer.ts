import type { Content } from '../../sim/content.ts';
import type { Vec2 } from '../../sim/world.ts';

/** Everything the game needs from a renderer. Implementations only draw; they decide nothing. */
export interface Renderer {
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
  /** The ground position the camera is centred on. */
  focus: Vec2;
  actors: readonly ActorView[];
}

export interface ActorView {
  id: number;
  kind: string;
  position: Vec2;
  facing: number;
}

/** Renderer-neutral appearance. Colours are 0xrrggbb. */
export interface Look {
  color: number;
  height: number;
  light?: { color: number; intensity: number; range: number };
}
