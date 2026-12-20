import type * as THREE from 'three/webgpu';
import type { AreaView, EffectStyle, EffectView, View } from '../renderer.ts';
import { createCharge } from './effects/charge.ts';
import { createClaw } from './effects/claw.ts';
import { createDeath } from './effects/death.ts';
import { createExplosion, crystal, fire } from './effects/explosion.ts';
import { createHearts } from './effects/hearts.ts';
import { createImpact } from './effects/impact.ts';
import { createLeech } from './effects/leech.ts';
import { createNova } from './effects/nova.ts';
import { createOrb } from './effects/orb.ts';
import { createSlam } from './effects/slam.ts';
import { createSlash } from './effects/slash.ts';
import { createThrow } from './effects/throw.ts';
import { createWarp } from './effects/warp.ts';
import { createAreas } from './ground.ts';
import { rgb } from './instances.ts';
import type { Wave } from './postProcessing.ts';
import { createStage } from './stage.ts';

/** Draws one frame of an effect. `seconds` is how long the frame took. */
type Draw = (effect: EffectView, seconds: number) => void;

/**
 * One kind of effect. Called once when an effect begins, for anything that happens only then.
 * Returns how to draw every frame, if there is more to it.
 */
export type Effect = (effect: EffectView, start: Start) => Draw | undefined;

interface Start {
  /** Something random, to make each one look different. */
  seed: number;
  /** Lower if it begins together with many others, so that they don't add up to plain white. */
  share: number;
  /** Smaller together with many others. Large see-through shapes on top of each other are slow. */
  scale: number;
}

/** Turns renderer-neutral effects into light, particles and moving shapes. */
export function createEffects(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const stage = createStage(scene, camera);
  const areaShapes = stage.layer(createAreas(scene));
  const styles: Record<EffectStyle, Effect> = {
    charge: createCharge(stage),
    slash: createSlash(stage),
    claw: createClaw(stage),
    throw: createThrow(stage),
    nova: createNova(stage),
    fire: createExplosion(stage, fire),
    void: createExplosion(stage, crystal),
    orb: createOrb(stage),
    leech: createLeech(stage),
    impact: createImpact(stage),
    death: createDeath(stage),
    slam: createSlam(stage),
    warp: createWarp(stage),
    hearts: createHearts(stage),
  };
  let running = new Map<number, Draw | undefined>();

  const showArea = ({ position, facing, radius, arc, color, opacity }: AreaView) =>
    areaShapes.add([position.x, position.y, radius, facing], [arc, opacity, 0, 0], rgb(color));

  return {
    /** `now` is in seconds and never jumps. Returns what else the picture needs. */
    show(
      now: number,
      { focus, areas, effects }: Pick<View, 'focus' | 'areas' | 'effects'>,
    ): { shake: number; waves: Wave[] } {
      const seconds = stage.beginFrame(now, focus);

      const starting = new Map<EffectStyle, number>();
      for (const { id, style } of effects) {
        if (!running.has(id)) starting.set(style, (starting.get(style) ?? 0) + 1);
      }
      const next: typeof running = new Map();
      for (const effect of effects) {
        const { id, style } = effect;
        const share = 1 / Math.sqrt(starting.get(style) ?? 1);
        const draw = running.has(id)
          ? running.get(id)
          : styles[style](effect, { seed: Math.random() * 20, share, scale: Math.sqrt(share) });
        next.set(id, draw);
        draw?.(effect, seconds);
      }
      running = next;

      for (const area of areas) showArea(area);
      return stage.endFrame();
    },
  };
}
