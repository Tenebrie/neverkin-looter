import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { ActorView, GarmentName } from '../renderer.ts';
import { DEER_WAIST } from './deerSurface.ts';
import { createDryad, createDryadEnby, createDryadMan } from './dryadModel.ts';
import { getGarment } from './garments/allGarments.ts';

// Cloth on the back of a deer has to stay outside of the deer, however that moves.

const STEP = 1 / 60;
/** Less than this can't be seen, in metres. */
const TOLERANCE = 0.002;

const describe = (at: THREE.Vector3) =>
    at
        .toArray()
        .map((one) => one.toFixed(2))
        .join();

/** Someone in a drape, whose cloth can be compared with the body under it. */
function createWearer(name: GarmentName, create = createDryad) {
    const material = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
    const model = create({ name: 'dryad', color: 0x6fca4f, height: 3.1 }, 0.6, () => material);
    const { body, wear, sway } = model;
    const listMeshes = () => {
        const meshes: THREE.Mesh[] = [];
        body.traverse((one) => {
            if (one instanceof THREE.Mesh) meshes.push(one as THREE.Mesh);
        });
        return meshes;
    };
    const countCorners = ({ geometry }: THREE.Mesh) => geometry.getAttribute('position').count;
    const own = listMeshes();
    wear?.([getGarment(name, 0x446688)]);
    const worn = listMeshes().filter((mesh) => !own.includes(mesh));
    // The cloth has by far the most corners. The rest is sewn onto it.
    const cloth = worn.toSorted((a, b) => countCorners(b) - countCorners(a))[0];
    const trunk = own[0];
    if (!cloth || !trunk?.parent) throw new Error('No cloth, or nobody under it');
    const deer = trunk.parent;
    // All of the deer apart from its tail, whose place is outside, and the waist that grows out of it.
    const under = own.filter(({ parent }) => {
        for (let one = parent; one; one = one.parent) if (one === deer) return true;
        return false;
    });
    const [, tail] = under;
    const waist = own.find(({ parent }) => parent?.parent === deer.parent);
    if (!tail || !waist) throw new Error('No tail, or no waist');
    const solid = [...under.filter((mesh) => mesh !== tail), waist];
    let clock = 0;
    const ray = new THREE.Raycaster();
    const [from, to] = [new THREE.Vector3(), new THREE.Vector3()];
    /** How far these reach along a line, as seen from the deer, in metres. */
    const reach = (meshes: THREE.Mesh[], start: THREE.Vector3, way: THREE.Vector3) => {
        from.copy(start).applyMatrix4(deer.matrixWorld);
        to.copy(start).add(way).applyMatrix4(deer.matrixWorld).sub(from);
        const size = to.length();
        ray.set(from, to.divideScalar(size));
        const far = ray.intersectObjects(meshes, false).at(-1);
        return far && far.distance / size;
    };
    return {
        move(speed: number, pose?: ActorView['pose']) {
            body.position.x += speed * STEP;
            sway?.((clock += STEP), STEP, 0, pose);
        },
        /**
         * Where the body comes through the cloth, and by how much. With `isWhole`, also where it has a hole,
         * which only makes sense while she stands, as it may swing open.
         */
        findClipping(isWhole = false) {
            body.updateMatrixWorld(true);
            const found: string[] = [];
            const compare = (start: THREE.Vector3, way: THREE.Vector3, isCovered: boolean) => {
                const at = reach([cloth], start, way);
                const inside = reach(solid, start, way) ?? 0;
                const where = `${describe(start)} towards ${describe(way)}`;
                if (at === undefined) {
                    if (isCovered && isWhole) found.push(`hole ${where}`);
                } else if (at < inside - TOLERANCE)
                    found.push(`${(inside - at).toFixed(3)} at ${where}`);
            };
            for (let x = -0.92; x < 0.27; x += 0.045)
                for (let turn = -1.9; turn <= 1.9; turn += 0.19)
                    compare(
                        new THREE.Vector3(x, 1.05, 0.001),
                        new THREE.Vector3(0, Math.cos(turn), Math.sin(turn)),
                        x > -0.85 && x < -0.12 && Math.abs(turn) < 1.2,
                    );
            // Where her legs swing behind it.
            for (const y of [0.8, 0.9, 1])
                for (let x = -1; x < 0.3; x += 0.045)
                    for (const side of [-1, 1])
                        compare(new THREE.Vector3(x, y, 0), new THREE.Vector3(0, 0, side), false);
            // Around the waist, level.
            for (const y of [1.28, 1.32, 1.36])
                for (let turn = -1.5; turn <= 1.5; turn += 0.25)
                    compare(
                        new THREE.Vector3(DEER_WAIST.x, y, 0),
                        new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn)),
                        true,
                    );
            return found;
        },
    };
}

const LASTS = { windup: 0.38, recovery: 0.36 };

it.each([
    ['caparison', 'hers', createDryad],
    ['caparison', 'his', createDryadMan],
    ['caparison', 'theirs', createDryadEnby],
    ['barding', 'hers', createDryad],
] as const)(
    'lies around the waist and over the back without a hole: %s, %s',
    (name, _who, create) => {
        const wearer = createWearer(name, create);
        for (let frame = 0; frame < 40; frame++) wearer.move(0);
        expect(wearer.findClipping(true)).toEqual([]);
    },
);

it.each([
    ['caparison', 3],
    ['caparison', 8],
    ['caparison', -5],
    ['barding', 8],
] as const)('stays outside of a body that runs: %s at %s', (name, speed) => {
    const wearer = createWearer(name);
    for (let frame = 0; frame < 100; frame++) {
        wearer.move(speed);
        if (frame > 30 && frame % 6 === 0) expect(wearer.findClipping()).toEqual([]);
    }
    // As she stops, too.
    for (let frame = 0; frame < 6; frame++) {
        wearer.move(0);
        expect(wearer.findClipping()).toEqual([]);
    }
});

it.each(['thrust', 'kick', 'whirl'] as const)('stays outside of a body in a %s', (name) => {
    const wearer = createWearer('caparison');
    for (let frame = 0; frame < 30; frame++) wearer.move(0);
    for (let frame = 0; frame < 44; frame++) {
        const progress = -1 + frame / 22;
        wearer.move(0, { name, progress, lasts: LASTS });
        if (frame % 4 === 0) expect(wearer.findClipping()).toEqual([]);
    }
});
