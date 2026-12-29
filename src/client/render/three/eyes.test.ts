import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { ActorModel, HatName } from '../renderer.ts';
import { createActorModel } from './actorModels.ts';
import { GYRFALCON, HAWK, SECRETARY } from './birdModel.ts';
import { FAWN_COLORS } from './dryadLooks.ts';
import type { EyeColors, EyeCut } from './eyes.ts';
import { createEyes } from './eyes.ts';
import { createSkin, createSurfaceOf } from './facetedSkin.ts';
import { hatModels } from './hatModels.ts';
import { createUpright } from './loftShapes.ts';
import { DEER_WITCH_COLORS } from './witchDeer.ts';
import { HUMAN_IRIS } from './witchModel.ts';
import { dressActor } from './wornModels.ts';

// Whether everyone has two eyes that can be seen, whatever grows over their faces or is worn on their heads.

const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });

const FACES: readonly (readonly [model: ActorModel, iris: THREE.Color])[] = [
    ...(['dryad', 'dryadMan', 'dryadEnby'] as const).map(
        (name) => [{ name, color: 0x6fca4f, height: 3.1 }, FAWN_COLORS.iris] as const,
    ),
    ...(['witchDeer', 'witchDeerMan', 'witchDeerEnby'] as const).map(
        (name) => [{ name, color: 0xffffff, height: 3.1 }, DEER_WITCH_COLORS.iris] as const,
    ),
    ...(['witch', 'witchMan', 'witchEnby'] as const).map(
        (name) => [{ name, color: 0xffffff, height: 2 }, HUMAN_IRIS.hexdealer] as const,
    ),
    ...(['humanWarden', 'humanWardenMan', 'humanWardenEnby'] as const).map(
        (name) => [{ name, color: 0xffffff, height: 2 }, HUMAN_IRIS.warden] as const,
    ),
    ...(
        [
            ['birdDancer', SECRETARY],
            ['birdHexdealer', GYRFALCON],
            ['birdWarden', HAWK],
        ] as const
    ).map(([name, { raptorIris }]) => [{ name, color: 0xffffff, height: 2 }, raptorIris] as const),
];

function createFace(source: ActorModel, hat?: HatName) {
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    if (hat) dressActor(model, [{ name: hat, color: 0x808080, slot: 'head' }], createMaterial);
    for (let time = 0; time < 0.5; time += 1 / 60)
        model.sway?.(time, 1 / 60, 0, undefined, 1, { worn: 1, isChanged: false });
    model.body.updateMatrixWorld(true);
    return model.body;
}
const isInSight = (one: THREE.Object3D): boolean =>
    one.visible && (one.parent === null || isInSight(one.parent));

/** The middles of all pieces of an iris, those of the left eye first. */
function findIrises(body: THREE.Object3D, iris: THREE.Color) {
    const eyes: [THREE.Vector3[], THREE.Vector3[]] = [[], []];
    body.traverse((one) => {
        if (!(one instanceof THREE.Mesh) || !isInSight(one)) return;
        const { geometry } = one as THREE.Mesh;
        const [position, colors] = [
            geometry.getAttribute('position'),
            geometry.getAttribute('color'),
        ];
        if (!colors) return;
        for (let index = 0; index + 2 < position.count; index += 3) {
            const isIris =
                Math.abs(colors.getX(index) - iris.r) < 1e-4 &&
                Math.abs(colors.getY(index) - iris.g) < 1e-4 &&
                Math.abs(colors.getZ(index) - iris.b) < 1e-4;
            if (!isIris) continue;
            const middle = new THREE.Vector3();
            for (const corner of [index, index + 1, index + 2])
                middle.add(new THREE.Vector3().fromBufferAttribute(position, corner));
            middle.divideScalar(3);
            eyes[middle.z < 0 ? 0 : 1].push(one.localToWorld(middle));
        }
    });
    return eyes;
}

const ray = new THREE.Raycaster();
/** Which share of some spots is seen by someone who looks from `steep` degrees above and `around` from ahead. */
function measureSeen(
    body: THREE.Object3D,
    spots: readonly THREE.Vector3[],
    steep: number,
    around: number,
): number {
    const [up, aside] = [steep, around].map(THREE.MathUtils.degToRad) as [number, number];
    const way = new THREE.Vector3(
        Math.cos(up) * Math.cos(aside),
        Math.sin(up),
        Math.cos(up) * Math.sin(aside),
    );
    const meshes: THREE.Object3D[] = [];
    body.traverse((one) => void (one instanceof THREE.Mesh && isInSight(one) && meshes.push(one)));
    // What lies on an iris is part of the eye.
    const onEye = 0.012;
    const seen = spots.filter((spot) => {
        ray.set(spot.clone().addScaledVector(way, onEye), way);
        ray.far = 2;
        return ray.intersectObjects(meshes, false).length === 0;
    });
    return seen.length / spots.length;
}

describe.each(FACES.map(([model, iris]) => ({ name: model.name, model, iris })))(
    'the eyes of a $name',
    ({ model, iris }) => {
        it('are two, and nothing hides them', () => {
            const body = createFace(model);
            const eyes = findIrises(body, iris);
            for (const [index, spots] of eyes.entries()) {
                expect(spots.length).toBeGreaterThan(3);
                const side = index === 0 ? -1 : 1;
                expect(measureSeen(body, spots, 5, 0)).toBeGreaterThan(0.6);
                expect(measureSeen(body, spots, 8, side * 45)).toBeGreaterThan(0.6);
            }
        });

        it('can be seen from the camera of the game', () => {
            const body = createFace(model);
            const eyes = findIrises(body, iris);
            const seen = eyes.map((spots, index) =>
                measureSeen(body, spots, 57, index === 0 ? -20 : 20),
            );
            expect(Math.max(...seen)).toBeGreaterThan(0.3);
        });

        // The peak of one cap hangs down over the eyes of everyone but deer, as it always has.
        const hats = (Object.keys(hatModels) as HatName[]).filter(
            (hat) => hatModels[hat].hides !== 'head' && hat !== 'peakedCap',
        );
        it.each(hats)('are under the brim of a %s', (hat) => {
            const body = createFace(model, hat);
            const seen = findIrises(body, iris).map((spots) => measureSeen(body, spots, 5, 0));
            expect(Math.max(...seen)).toBeGreaterThan(0.5);
        });
    },
);

it.each(['birdDancer', 'birdHexdealer', 'birdWarden'] as const)(
    'gives a %s other eyes only if her model says so',
    (name) => {
        const [, iris] = FACES.find(([model]) => model.name === name) ?? [];
        const count = (more: Partial<ActorModel>) =>
            findIrises(
                createFace({ name, color: 0xffffff, height: 2, ...more } as ActorModel),
                iris ?? new THREE.Color(),
            ).flat().length;
        expect(count({})).toBeGreaterThan(0);
        expect(count({ eyes: 'lifelike' })).toBe(0);
    },
);

describe('eyes on any skin', () => {
    const CUT: EyeCut = {
        ...{ around: 0.5, y: 0.01, half: 0.035, top: 0.024, bottom: 0.018, tilt: 0.2 },
        ...{ iris: 0.02, rise: 0, pupil: 0.008, glint: 0.006, line: 0.008 },
        lid: { inner: 0.4, outer: 0.8 },
    };
    const COLORS: EyeColors = {
        dark: new THREE.Color(0x111111),
        iris: new THREE.Color(0xff0000),
        lid: new THREE.Color(0x886644),
    };
    /** About as round as a face. */
    const RINGS = [
        [-0.1, 0, 0.14, 0.12, 0.125],
        [-0.02, 0, 0.15, 0.13, 0.135],
        [0.05, 0, 0.158, 0.145, 0.145],
        [0.12, -0.005, 0.13, 0.14, 0.13],
    ] as const;
    const read = (shape: THREE.BufferGeometry) => {
        const position = shape.getAttribute('position');
        return Array.from({ length: position.count }, (_, index) =>
            new THREE.Vector3().fromBufferAttribute(position, index),
        );
    };
    const own = createSkin(RINGS, 10);
    const shape = createUpright(RINGS, 10, { start: 0, end: 0 });
    const skins = {
        'one of its own': { skin: own, shape: own.createShape() },
        'that of a shape': { skin: createSurfaceOf(shape), shape },
    };
    it.each(Object.entries(skins))(
        'lie on %s, one like the other',
        (_name, { skin, shape: under }) => {
            const surface = createSurfaceOf(under);
            const shapes = createEyes(skin, CUT, COLORS);
            const half = shapes.length / 2;
            for (const [index, shape] of shapes.slice(0, half).entries()) {
                const [left, right] = [read(shape), read(shapes[half + index]!)];
                const reach = (corners: readonly THREE.Vector3[]) =>
                    new THREE.Box3().setFromPoints(
                        corners.map(({ x, y, z }) => new THREE.Vector3(x, y, Math.abs(z))),
                    );
                const [one, other] = [reach(left), reach(right)];
                // Only the light in them falls from one side.
                const isGlint = index === half - 3;
                if (!isGlint) {
                    // Nor are the halves of a face cut the same way on both sides.
                    expect(one.min.distanceTo(other.min)).toBeLessThan(0.003);
                    expect(one.max.distanceTo(other.max)).toBeLessThan(0.003);
                }
                for (const at of [...left, ...right]) {
                    const { at: on, out } = surface.find([Math.atan2(at.z, at.x), at.y]);
                    const above = at.clone().sub(on).dot(out);
                    expect(above).toBeGreaterThan(0.0005);
                    expect(above).toBeLessThan(0.012);
                }
            }
        },
    );

    it('have an iris that the lid cuts, however far that is closed', () => {
        const { skin } = skins['that of a shape'];
        const getTop = (open: number) => {
            const shapes = createEyes(
                skin,
                { ...CUT, tilt: 0, lid: { inner: open, outer: open } },
                COLORS,
            );
            return Math.max(...read(shapes[1]!).map(({ y }) => y)) - CUT.y;
        };
        expect(getTop(0.2)).toBeLessThan(CUT.top * 0.2 + 0.002);
        expect(getTop(0.6)).toBeLessThan(CUT.top * 0.6 + 0.002);
        expect(getTop(0.6)).toBeGreaterThan(getTop(0.2) + 0.005);
    });
});
