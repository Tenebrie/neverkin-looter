import * as THREE from 'three/webgpu';
import type { Plumage } from './birdPlumage.ts';
import { paintIn } from './birdPlumage.ts';
import { createBlade, createLoft, mergeShapes, paintShape, ramp } from './loftShapes.ts';
import type { ChainRest } from './lyingChain.ts';
import { createLyingChain } from './lyingChain.ts';
import type { Growth } from './personShapes.ts';
import { createSpring } from './spring.ts';

// The long tail of a bird person. It grows from the lower back, above whatever is worn around the hips, and lies over it.

const paint = new THREE.Color();

/** How long each part of it is, from its root on, and how many feathers begin in it. */
const TAIL = { parts: 4, long: 0.23, feathers: 5 };
/** Where it grows, from the hips up, and how far to either side it reaches there and at its end. */
const ROOT = { x: -0.045, y: 0.205, wide: 0.07, end: 0.15 };
/** How far each part hangs away from straight down when nothing is under it, in radians. */
const HANGING = [0.95, 0.78, 0.64, 0.56];

/** One part of it, which hangs along -y from where the one before it ends. */
function createTailPart({ shimmer, dark, main }: Plumage, part: number): THREE.BufferGeometry {
    const [root, middle, end] = shimmer;
    const { parts, long, feathers } = TAIL;
    const shapes = Array.from({ length: feathers }, (_, index) => {
        const aside = index - (feathers - 1) / 2;
        // The ones in the middle are the longest, and only they reach the end.
        const last = parts - Math.abs(aside) * 0.75;
        if (part >= last) return undefined;
        const isEnd = part + 1 >= last;
        const spread = (at: number) => aside * (0.014 + at * 0.016);
        const wide = (at: number) =>
            0.019 + 0.011 * ramp(at, 0, 0.8) + 0.014 * Math.sin((at / last) * Math.PI);
        const reach = Math.min(1, last - part);
        // Like a roof, the outer ones lower, as what they lie on is round.
        const lies = 0.011 * Math.abs(aside);
        return paintShape(
            createLoft(
                [
                    { at: [lies, 0.02, spread(part)], size: [0.006, wide(part)] },
                    {
                        at: [lies, -long * reach * 0.6, spread(part + reach * 0.6)],
                        size: [0.006, wide(part + 0.6)],
                    },
                    {
                        at: [lies, -long * reach, spread(part + reach)],
                        size: isEnd ? [0.003, 0.012] : [0.006, wide(part + 1)],
                    },
                ],
                { up: [-1, 0, 0], sides: 4, start: 0, ...(isEnd && { end: 0.07 }) },
            ),
            (corner, normal) => {
                const at = (part - corner.y / long) / parts;
                paint
                    .copy(root)
                    .lerp(middle, ramp(at, 0, 0.5))
                    .lerp(end, ramp(at, 0.5, 1));
                return paint.lerp(dark, 0.45 * ramp(normal.x, -0.2, 0.8));
            },
            0.1,
        );
    });
    // Short ones over its root.
    const coverts =
        part > 0
            ? []
            : [-2, 2, -1, 1, 0].map((aside) =>
                  paintShape(
                      createBlade(
                          [-0.002, 0.035, aside * 0.014],
                          [
                              -0.022 + Math.abs(aside) * 0.004,
                              -0.15 + Math.abs(aside) * 0.022,
                              aside * 0.034,
                          ],
                          0.034,
                          [-1, 0, aside * 0.12],
                      ),
                      paintIn(main),
                  ),
              );
    return mergeShapes([...shapes.filter((one) => one !== undefined), ...coverts]);
}

/** How far either edge of it is from its middle, `along` it as a share of its parts. */
const getHalf = (along: number) => 0.058 + 0.032 * Math.min(along, 2.7);

/** Grows a tail, and returns what moves it. It trails in the wind of running, and never sinks into clothes. */
export function growTail(plumage: Plumage, pelvis: THREE.Object3D, material: THREE.Material) {
    const parts: THREE.Group[] = [];
    for (let index = 0; index < TAIL.parts; index++) {
        const part = new THREE.Group();
        part.name = 'tail';
        if (index === 0) part.position.set(ROOT.x, ROOT.y, 0);
        else part.position.y = -TAIL.long;
        part.add(new THREE.Mesh(createTailPart(plumage, index), material));
        (parts[index - 1] ?? pelvis).add(part);
        parts.push(part);
    }
    const lifts = parts.map((_, index) => createSpring(2.2 - index * 0.3, 0.5, 1.6));
    const swings = parts.map((_, index) => createSpring(1.6 - index * 0.2, 0.35, 0.7));
    const lie = createLyingChain({
        root: { back: -ROOT.x, up: ROOT.y },
        links: parts.map((_, index) => ({
            long: TAIL.long,
            half: ROOT.wide + ((ROOT.end - ROOT.wide) * index) / (TAIL.parts - 1),
        })),
        above: 0.036,
    });
    const wanted: ChainRest = HANGING.slice();
    /** Spots on each part near its edges, and where they are, for the wings to stay beside. */
    const spots = parts.flatMap((_, index) =>
        [0.3, 0.9].flatMap((down) =>
            [-1, 1].map((side) => ({
                index,
                at: new THREE.Vector3(0, -down * TAIL.long, side * getHalf(index + down)),
            })),
        ),
    );
    const edges = spots.map(({ at }) => at.clone());
    const toPelvis = parts.map(() => new THREE.Matrix4());
    const move = ({ clock, step, pace, ahead, aside, rise, clothes }: Growth) => {
        for (const [index, rest] of HANGING.entries()) {
            const wind = Math.max(0, ahead) * (0.035 + index * 0.012) + rise * 0.3;
            const wave = Math.sin(clock * 1.3 - index * 0.8) * 0.03 * (1 + pace);
            wanted[index] = lifts[index]?.update(rest + wind + wave, 0, step) ?? rest;
        }
        const angles = lie(wanted, clothes, step);
        for (const [index, part] of parts.entries()) {
            part.rotation.z = (angles[index - 1] ?? 0) - (angles[index] ?? 0);
            part.rotation.x =
                swings[index]?.update(
                    aside * -0.03 + Math.sin(clock * 0.9 - index * 0.7) * 0.035,
                    0,
                    step,
                ) ?? 0;
        }
        for (const [index, part] of parts.entries()) {
            part.updateMatrix();
            const [own, before] = [toPelvis[index], toPelvis[index - 1]];
            if (before) own?.multiplyMatrices(before, part.matrix);
            else own?.copy(part.matrix);
        }
        for (const [at, spot] of spots.entries()) {
            const own = toPelvis[spot.index];
            if (own) edges[at]?.copy(spot.at).applyMatrix4(own);
        }
    };
    return { move, /** As seen from the pelvis, as of the last frame. */ edges };
}
