import { createLiquidMotion, THICK } from './liquidMotion.ts';
import { createLiquidShader } from './liquidShader.ts';
import { POLLEN_SHADER } from './pollenShader.ts';
import type { VesselLook } from './vesselLook.ts';

/** Thick sap, lit from inside, in a warm haze with pollen. */
export const sapLook: VesselLook = {
    holds: `${createLiquidShader(0.4)}
vec3 holds(vec2 p, float jitter, float pixel) {
  return fill(p, Stuff(vec3(.20, .050, .004), vec3(.96, .42, .03), vec3(1., .84, .38), 1.35, .38, 1.9, 1.2, .25 * uLevel), jitter);
}
`,
    mist: `${POLLEN_SHADER}
vec3 ownMist(vec2 p, float cloud, float vein) {
  return uMood * (ramp(.25, .85, cloud) * .50 + vein * .10) + vec3(1., .80, .38) * pollen(p, uTime) * 1.1;
}
`,
    tint: [1, 0.5, 0.07],
    alloy: [0.66, 0.52, 0.34],
    showsAmount: true,
    createMotion() {
        const liquid = createLiquidMotion(THICK);
        return {
            move: ({ amount, full }, seconds) => liquid.move({ now: amount, most: full }, seconds),
            describe: liquid.describe,
            get power() {
                return liquid.level;
            },
            mood: [1, 0.6, 0.1],
        };
    },
};
