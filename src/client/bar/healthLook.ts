import { createLiquidMotion, THIN } from './liquidMotion.ts';
import { createLiquidShader } from './liquidShader.ts';
import type { Uniforms } from './glPass.ts';
import { approach, clamp01 } from './motion.ts';

/** Health: red and alive, with a heartbeat that quickens when little is left. */
export const HEALTH_LOOK = {
    holds: `${createLiquidShader(1)}
vec3 holds(vec2 p, float jitter, float pixel) {
  float beat = fract(uBeats); beat = exp(-beat * 5.) + .55 * exp(-abs(beat - .24) * 16.);
  vec3 light = fill(p, Stuff(vec3(.15, .004, .04), vec3(.95, .045, .12), vec3(1., .52, .26), 1.9, 1., 2.3, 1.15, beat * (.22 + uLow * .9)), jitter);
  vec3 at = onGlass(p);
  return light + vec3(1., .60, .40) * motes(p, .32, .09, .16) * ramp(.02, -.12, at.y - surfaceAt(at.xz, uLevel)) * .45;
}
`,
    tint: [1, 0.16, 0.16],
    alloy: [0.62, 0.44, 0.42],
} as const;

/** All as parts of the most health one can have. */
export interface Health {
    level: number;
    /** What is left of the barrier, as a part of a whole one. */
    barrier: number;
    /** Health that poison lays claim to. */
    poison: number;
}

/** Heartbeats per second, at ease and when little is left. */
const PULSE = { calm: 1.05, low: 2 };
/** It starts to sound the alarm below the first, and is loudest at the second. */
const LOW = { from: 0.38, to: 0.18 };

export function createHealthMotion() {
    const liquid = createLiquidMotion(THIN);
    let [shell, poison, lastBarrier] = [0, 0, 0];
    /** Heartbeats so far. Added up, as the time times a pulse that changes would leap. */
    let beats = 0;
    const getLow = () => clamp01((LOW.from - liquid.level) / (LOW.from - LOW.to));
    return {
        move(health: Health, seconds: number): void {
            // Frost that a hit breaks off.
            if (health.barrier < lastBarrier - 0.01) liquid.flash(0.5);
            lastBarrier = health.barrier;
            liquid.move(health.level, seconds);
            beats = (beats + (PULSE.calm + (PULSE.low - PULSE.calm) * getLow()) * seconds) % 1;
            shell = approach(shell, health.barrier, 7, seconds);
            poison = approach(poison, clamp01(health.poison), 2.5, seconds);
        },
        get level() {
            return liquid.level;
        },
        get hit() {
            return liquid.hit;
        },
        describe: (): Uniforms => ({
            ...liquid.describe(),
            uShell: shell,
            uPoison: poison,
            uLow: getLow(),
            uBeats: beats,
        }),
    };
}
