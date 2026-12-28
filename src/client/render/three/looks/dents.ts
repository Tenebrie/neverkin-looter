import type * as THREE from 'three/webgpu';
import { abs, atan, float, floor, hash, max, mix, select, vec2 } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import type { LayMark } from '../floorMarks.ts';
import { createFloorMarks } from '../floorMarks.ts';
import { four } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { TAU } from '../stage.ts';
import type { GroundLook } from './groundLook.ts';

/** How many cracks may run out from the middle. */
const CRACKS = 9;

/**
 * What weight does to a floor. Something light only scrapes it. Something heavy leaves a dent in dust, with cracks whose
 * pieces no longer lie quite level.
 */
export const createDents = (stage: Stage) =>
    createFloorMarks(stage, {
        ...{ lasts: { least: 2, perWeight: 5.5 }, fades: 2.4, cools: 0.28 },
        paint({ point, noise, radius, seed, age, weight, heat }) {
            const away = point.length();
            const own = seed.mul(7);
            const [coarse, middling, fine, grit] = [noise.x, noise.y, noise.z, noise.w];
            const inside = ramp(1, 0.7, away);
            const heavy = ramp(0.35, 0.85, weight);

            // They wander on their way out, and each ends somewhere else, thinner and thinner.
            const around = atan(point.y, point.x)
                .div(TAU)
                .add(0.5)
                .mul(CRACKS)
                .add(coarse.mul(0.5))
                .add(middling.mul(0.24))
                .add(fine.mul(0.13))
                .add(CRACKS);
            const pick = (index: THREE.Node<'float'>, salt: number) =>
                hash(
                    index
                        .mod(CRACKS)
                        .add(floor(own.mul(131)))
                        .add(salt),
                );
            const closest = floor(around.add(0.5));
            const aside = around.sub(closest).div(CRACKS).mul(TAU).mul(away);
            const reach = pick(closest, 0).mul(0.6).add(0.32);
            // Hardly wider in a large dent than in a small one.
            const fineness = float(2.4).div(radius.max(0.5)).sqrt();
            const thin = (
                width: THREE.Node<'float'>,
                off: THREE.Node<'float'>,
                left: THREE.Node<'float'>,
            ) =>
                ramp(
                    left.mul(width).add(0.004).mul(fineness),
                    left.mul(width).mul(0.25).mul(fineness),
                    abs(off),
                );
            const crack = thin(
                grit.mul(0.02).add(0.021),
                aside,
                away.div(reach).oneMinus().max(0),
            ).mul(ramp(reach, reach.sub(0.12), away));
            // Here and there, one breaks across to the next.
            const piece = floor(around);
            const breaksAt = pick(piece, 200)
                .mul(0.3)
                .add(0.3)
                .add(coarse.mul(0.16))
                .add(fine.mul(0.08));
            const breaks = select(pick(piece, 400).greaterThan(0.45), float(1), float(0));
            const across = thin(grit.mul(0.015).add(0.012), away.sub(breaksAt), float(1)).mul(
                breaks,
            );
            // Where they meet is a dent rather than a hole.
            const broken = max(crack.mul(ramp(0, 0.3, away).mul(0.75).add(0.25)), across);
            // One side of a crack stands up a little, and catches the light.
            const lifted = ramp(0.05, 0.018, abs(aside.sub(0.026)))
                .mul(ramp(reach, reach.sub(0.2), away))
                .mul(ramp(0, 0.3, away))
                .mul(0.26);
            const ring = select(away.greaterThan(breaksAt), breaks.mul(50), float(0));
            const tilted = pick(piece.add(ring), 600)
                .sub(0.5)
                .mul(0.55)
                .mul(ramp(0.85, 0.55, away))
                .mul(ramp(0, 0.25, away));
            const dent = ramp(0.62, 0, away.add(coarse.mul(0.18))).mul(0.5);

            // It comes down in patches around where it was thrown up.
            const settled = ramp(0.1, 1.3, age);
            const dust = ramp(-0.15, 0.55, coarse.add(fine.mul(0.35)))
                .mul(ramp(0.1, 0.55, away))
                .mul(settled)
                .mul(0.3);

            const scrapes = stage.floorNoise.around(
                vec2(point.x.mul(0.14).add(own), point.y.mul(1.1).add(own.mul(3))),
            ).x;
            const scraped = ramp(0.12, 0.5, abs(scrapes)).mul(ramp(0.75, 0.2, away));
            const scuffed = scraped.mul(select(scrapes.greaterThan(0), -0.34, 0.2));

            const pounded = tilted.add(lifted).sub(dent).sub(broken.mul(0.75));
            const changed = mix(scuffed.mul(ramp(0, 0.3, weight)), pounded.mul(heavy), heavy)
                .add(dust.mul(ramp(0, 0.8, weight)))
                .mul(inside);
            const glow = mix(four('main').xyz, four('hot').xyz, heat.mul(0.5));
            return {
                light: glow.mul(broken).mul(heavy).mul(heat).mul(inside).mul(0.9),
                floor: changed.add(1).max(0.12),
            };
        },
    });

/** Whatever comes down on a floor breaks it, whatever it is made of. For what does nothing else to the ground. */
export const breakUnderSlams = (layDent: LayMark): GroundLook => ({
    ...{ bright: 0, flicker: 0 },
    leave: (mark, how) => how === 'slam' && layDent(mark),
});
