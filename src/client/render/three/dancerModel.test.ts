import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createDancer } from './dancerModel.ts';
import { tuckUnderPetals } from './dancerDress.ts';
import { getGarment } from './garments/allGarments.ts';

const STEP = 1 / 60;
const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });

function createOne() {
    const dancer = createDancer(
        { name: 'dancer', color: 0xffffff, height: 2 },
        0.5,
        createMaterial,
    );
    let clock = 0;
    const run = (
        frames: number,
        dress: number,
        pose?: Parameters<typeof sway>[3],
        step = STEP,
        isChanged = false,
    ) => {
        for (let frame = 0; frame < frames; frame++)
            sway((clock += step), step, 0, pose, 1, { worn: dress, isChanged });
    };
    const sway = dancer.sway!;
    const silk = dancer.materials[1];
    const petals: THREE.Mesh[] = [];
    dancer.body.traverse((one) => {
        if (one instanceof THREE.Mesh && one.material === silk) petals.push(one as THREE.Mesh);
    });
    return {
        ...dancer,
        run,
        petals,
        countPetals: () => petals.filter((one) => one.visible).length,
    };
}

/** How far the silk reaches from her middle. */
const getReach = (petals: readonly THREE.Mesh[]) =>
    Math.max(
        ...petals.map(({ geometry }) => {
            geometry.computeBoundingBox();
            const { min, max } = geometry.boundingBox ?? new THREE.Box3();
            return Math.max(max.x, max.z, -min.x, -min.z);
        }),
    );

describe('the dancer', () => {
    it('wears as many petals as she has ribbons, a moment after they change', () => {
        const { run, countPetals } = createOne();
        for (const worn of [6, 3, 0, 5, 1]) {
            run(30, worn / 6);
            expect(countPetals()).toBe(worn);
        }
    });

    it('keeps the short petals on top when all others are gone, and they never let those through', () => {
        const { body, materials, run, petals, countPetals } = createOne();
        const over: THREE.Mesh[] = [];
        body.traverse((one) => {
            if (one instanceof THREE.Mesh && one.material === materials[2])
                over.push(one as THREE.Mesh);
        });
        expect(over).toHaveLength(6);
        run(60, 0);
        expect(countPetals()).toBe(0);
        expect(over.every(({ visible }) => visible)).toBe(true);
        // One can't see through them, and they cover her thighs.
        for (const { geometry, material } of over) {
            expect((material as THREE.Material).transparent).toBe(false);
            geometry.computeBoundingBox();
            expect(geometry.boundingBox?.min.y).toBeLessThan(-0.25);
        }

        /** How far out silk is on average at one height, seen from her hips. */
        const measure = (sheets: readonly THREE.Mesh[]) => {
            const found = sheets.flatMap(({ geometry }) => {
                const at = geometry.getAttribute('position');
                return Array.from({ length: at.count }, (_, index) => index)
                    .filter((index) => Math.abs(at.getY(index) + 0.12) < 0.06)
                    .map((index) => Math.hypot(at.getX(index), at.getZ(index)));
            });
            return found.reduce((sum, one) => sum + one, 0) / found.length;
        };
        for (let turn = 0; turn < 40; turn++) {
            body.rotation.y += 0.25;
            run(1, 1);
            if (turn > 15) expect(measure(over)).toBeGreaterThan(measure(petals));
        }
    });

    it('flies out into a flower as she spins, and falls back', () => {
        const { run, petals } = createOne();
        run(60, 1);
        const resting = getReach(petals);
        for (let frame = 0; frame < 24; frame++)
            run(1, 1, { name: 'pirouette', progress: frame / 60 });
        expect(getReach(petals)).toBeGreaterThan(resting + 0.1);
        run(120, 1);
        expect(getReach(petals)).toBeCloseTo(resting, 1);
    });

    it('keeps her silk in one piece when frames are slow and she is put elsewhere', () => {
        const { body, run, petals } = createOne();
        for (let frame = 0; frame < 40; frame++) {
            body.position.x += frame === 20 ? 500 : 0.7;
            body.rotation.y += 0.9;
            run(1, 1, undefined, 0.1);
        }
        const reach = getReach(petals);
        expect(Number.isFinite(reach)).toBe(true);
        expect(reach).toBeLessThan(2);
    });

    it('wears her dress over other clothes, and gets its colour back', () => {
        const { wear, petals } = createOne();
        const [petal] = petals;
        const getColor = () => petal?.geometry.getAttribute('color').getX(0);
        const own = getColor();
        wear?.([getGarment('kneeSkirt', 0x802020)]);
        expect(getColor()).not.toBe(own);
        wear?.([]);
        expect(getColor()).toBe(own);
    });

    it('keeps the tails of a coat under her petals', () => {
        const [tails] = getGarment('longCoat', 0x802020).cloth ?? [];
        if (!tails) throw new Error('A coat without tails');
        const tucked = tuckUnderPetals(tails);
        // The petals start this far to the side of her hips.
        expect(tucked.rows[0]?.side).toBeLessThan(0.155);
        tucked.rows.forEach((row, index) => {
            const before = tails.rows[index];
            expect(row.y).toBe(before?.y);
            expect(row.side).toBeLessThanOrEqual(before?.side ?? 0);
        });
    });
});
