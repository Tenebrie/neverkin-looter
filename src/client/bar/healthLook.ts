import type { Amount } from './liquidMotion.ts';
import { createLiquidMotion, getChange, getPart, THIN } from './liquidMotion.ts';
import { createLiquidShader } from './liquidShader.ts';
import type { Uniforms } from './glPass.ts';
import { approach, clamp01 } from './motion.ts';

/** Health: red and alive, with a heartbeat only when little is left, as it looks like being hurt. */
export const HEALTH_LOOK = {
    holds: `${createLiquidShader(1)}
vec3 holds(vec2 p, float jitter, float pixel) {
  float beat = fract(uBeats); beat = exp(-beat * 5.) + .55 * exp(-abs(beat - .24) * 16.);
  vec3 light = fill(p, Stuff(vec3(.15, .004, .04), vec3(.95, .045, .12), vec3(1., .52, .26), 1.9, 1., 2.3, 1.15, beat * uLow * 1.1), jitter);
  vec3 at = onGlass(p);
  return light + vec3(1., .60, .40) * motes(p, .32, .09, .16) * ramp(.02, -.12, at.y - surfaceAt(at.xz, uLevel)) * .45;
}
`,
    tint: [1, 0.16, 0.16],
    alloy: [0.62, 0.44, 0.42],
} as const;

export interface Health {
    health: Amount;
    barrier: Amount;
    /** Health that poison lays claim to, as a part of the most one can have. */
    poison: number;
}

/** Heartbeats per second, at ease and when little is left. */
const PULSE = { calm: 1.05, low: 2 };
/** It starts to sound the alarm below the first, and is loudest at the second. */
const LOW = { from: 0.38, to: 0.18 };

export function createHealthMotion() {
    const liquid = createLiquidMotion(THIN);
    let [shell, poison] = [0, 0];
    let lastBarrier: Amount = { now: 0, most: 0 };
    let isAlive = true;
    /** Heartbeats so far. Added up, as the time times a pulse that changes would leap. */
    let beats = 0;
    /** There is nothing left to warn of once they are dead. */
    const getLow = () => (isAlive ? clamp01((LOW.from - liquid.level) / (LOW.from - LOW.to)) : 0);
    return {
        move({ health, barrier, poison: claimed }: Health, seconds: number): void {
            isAlive = health.now > 0;
            // Frost that a hit breaks off.
            if (getChange(lastBarrier, barrier) < -0.01) liquid.flash(0.5);
            lastBarrier = barrier;
            liquid.move(health, seconds);
            beats = (beats + (PULSE.calm + (PULSE.low - PULSE.calm) * getLow()) * seconds) % 1;
            shell = approach(shell, getPart(barrier), 7, seconds);
            poison = approach(poison, clamp01(claimed), 2.5, seconds);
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
