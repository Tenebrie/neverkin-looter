import { abs, select, vec2, vec3 } from 'three/tsl';
import { createBrokenFloor } from '../brokenFloor.ts';
import { ramp } from '../colorRamp.ts';
import type { LayMark } from '../floorMarks.ts';
import { createFloorMarks } from '../floorMarks.ts';
import type { Stage } from '../stage.ts';
import type { GroundLook } from './groundLook.ts';

/** From this weight on, a floor breaks. */
const BREAKS = 0.45;

/** What something light does to a floor: it scrapes it along its way, and leaves a little dust. */
const createScuffs = (stage: Stage) =>
    createFloorMarks(stage, {
        ...{ lasts: { least: 2, perWeight: 5.5 }, fades: 2.4, cools: 0.28 },
        paint({ point, noise, seed, age, weight }) {
            const away = point.length();
            const own = seed.mul(7);
            const scrapes = stage.floorNoise.around(
                vec2(point.x.mul(0.14).add(own), point.y.mul(1.1).add(own.mul(3))),
            ).x;
            const scraped = ramp(0.12, 0.5, abs(scrapes)).mul(ramp(0.75, 0.2, away));
            const scuffed = scraped
                .mul(select(scrapes.greaterThan(0), -0.34, 0.2))
                .mul(ramp(0, 0.3, weight));
            // It comes down in patches around where it was thrown up.
            const dust = ramp(-0.15, 0.55, noise.x.add(noise.z.mul(0.35)))
                .mul(ramp(0.1, 0.55, away))
                .mul(ramp(0.1, 1.3, age))
                .mul(ramp(0, 0.8, weight))
                .mul(0.3);
            const inside = ramp(1, 0.7, away);
            return { light: vec3(0, 0, 0), floor: scuffed.add(dust).mul(inside).add(1) };
        },
    });

/** What weight does to a floor. Something light only scuffs it, and something heavy breaks it. */
export function createDents(stage: Stage): LayMark {
    const layScuff = createScuffs(stage);
    const breakFloor = createBrokenFloor(stage, {
        ...{ lasts: { least: 2.5, perWeight: 5.5 }, fades: 2.8, cools: 0.28 },
    });
    return (mark) => (mark.weight < BREAKS ? layScuff : breakFloor)(mark);
}

/** Whatever comes down on a floor breaks it, whatever it is made of. For what does nothing else to the ground. */
export const breakUnderSlams = (layDent: LayMark): GroundLook => ({
    ...{ bright: 0, flicker: 0 },
    leave: (mark, how) => how === 'slam' && layDent(mark),
});
