import { createLiquidShader } from './liquidShader.ts';
import { approach } from './motion.ts';
import { SHEETS_SHADER, VEILS_SHADER } from './silkShader.ts';
import type { VesselLook, VesselMotion } from './vesselLook.ts';

/** As many veils as the shader draws. */
const VEILS = 6;

export function createSilkMotion(): VesselMotion {
    // The widest first.
    const veils = Array.from({ length: VEILS }, () => 0);
    let last: number | undefined;
    let [spin, hurry, hit, gain, power] = [0, 0, 0, 0, 0];
    return {
        move({ amount, full }, seconds) {
            const worn = Math.round((amount / full) * VEILS);
            if (last === undefined) veils.fill(1, VEILS - worn);
            // When all of it comes home at once, it shines.
            else if (worn > last) gain = Math.max(gain, (worn - last) / VEILS);
            else if (worn < last) hit = Math.max(hit, 0.12 * (last - worn));
            last = worn;
            hit = approach(hit, 0, 6.5, seconds);
            gain = approach(gain, 0, 2.6, seconds);
            power = approach(power, worn / VEILS, 5, seconds);
            // The widest leaves first, and they come home from the inside out.
            let isMoving = false;
            for (const [index, there] of veils.entries()) {
                const isWorn = index >= VEILS - worn;
                const isNext = index === VEILS - 1 || (veils[index + 1] ?? 0) >= 0.45;
                if (isWorn && there < 1 && isNext)
                    veils[index] = Math.min(1, there + seconds * 3.4);
                else if (!isWorn && there > 0) veils[index] = Math.max(0, there - seconds * 1.9);
                else continue;
                isMoving = true;
            }
            hurry = approach(hurry, isMoving ? 1 : 0, 6, seconds);
            spin += seconds * (0.16 + hurry * 1.5);
        },
        describe: () => ({
            uWorn: veils,
            uSpin: spin,
            uHit: hit,
            uGain: gain,
            uPower: power,
        }),
        get power() {
            return power;
        },
        mood: [0.56, 0.47, 1],
    };
}

/** Six veils of ribbon silk, the last of them a small thing in the middle, among sheer cloth. */
export const silkLook: VesselLook = {
    holds: `${createLiquidShader(1)}${VEILS_SHADER}
vec3 holds(vec2 p, float jitter, float pixel) { return veils(p); }
`,
    mist: `${SHEETS_SHADER}
vec3 ownMist(vec2 p, float cloud, float vein) {
  return uMood * ramp(.3, .8, cloud) * .20 + sheets(p, uTime) * (.95 + 1.1 * cloud);
}
`,
    tint: [0.66, 0.46, 1],
    alloy: [0.62, 0.62, 0.74],
    showsAmount: false,
    createMotion: createSilkMotion,
};
