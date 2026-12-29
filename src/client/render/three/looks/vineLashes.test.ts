import * as THREE from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';
import type { Stage, WeaponEnd } from '../stage.ts';
import { SWEEP_SECONDS } from '../sweeps.ts';
import type { HitView, Lash } from './elementLook.ts';
import { createVineLashes } from './vineLashes.ts';

const FRAME = 1 / 60;
const theme = { hot: 0xffffff, main: 0x80ff40, deep: 0x204010 };
const swing: Lash = {
    ...{ x: 0, y: 0, facing: 0, radius: 3, arc: 1.5, way: 1, theme, seed: 1, strength: 1 },
    ...{ weapon: { reach: 1, height: 1.2, passed: 0 }, isHeavy: false },
};
const thrust: Lash = { ...swing, arc: undefined, width: 1, way: 'ahead' };
const hit = {
    ...{ theme, position: { x: 2, y: 0 }, level: 1, facing: 0, struck: 7 },
} as unknown as HitView;

/** What is drawn of one kind of vine: how many strands, and what shaders are told of the first. */
function readLayer({ geometry, visible }: THREE.Mesh) {
    const { instanceCount } = geometry as THREE.InstancedBufferGeometry;
    const read = (name: string) => [...geometry.getAttribute(`instance_${name}`).array.slice(0, 4)];
    return {
        strands: visible ? instanceCount : 0,
        place: read('place'),
        tip: read('shape'),
        end: read('begins'),
        tail: read('state')[0] ?? 0,
        head: read('state')[1] ?? 0,
    };
}

function createVines(weapon?: WeaponEnd) {
    const scene = new THREE.Scene();
    const layers: { flush(): void }[] = [];
    const stage = {
        ...{ scene, clock: 0, findSize: () => 1 },
        watchWeaponEnd: () => () => weapon,
        layer(added: { flush(): void }) {
            layers.push(added);
            return added;
        },
    };
    const shed = vi.fn<Parameters<typeof createVineLashes>[1]>();
    const lashes = createVineLashes(stage as unknown as Stage, shed);
    // Each kind of vine is followed by its shadow.
    const meshes = scene.children as THREE.Mesh[];
    const [swung, thrown, cracked] = [0, 2, 4].map((index) => () => readLayer(meshes[index]!));
    const kinds = { swung: swung!, thrown: thrown!, cracked: cracked! };
    const step = (seconds = FRAME) => {
        stage.clock += seconds;
        for (const layer of layers) layer.flush();
    };
    const run = (seconds: number, frame = FRAME) => {
        for (let left = seconds; left > 1e-6; left -= frame) step(frame);
    };
    const count = () => Object.values(kinds).reduce((sum, read) => sum + read().strands, 0);
    // The first frame always draws something, to prepare the shaders.
    step();
    step();
    return { ...lashes, ...kinds, meshes, step, run, count, shed };
}

describe('vines', () => {
    it('come with a swing, a thrust and a hit, and end by themselves', () => {
        const vines = createVines();
        expect(vines.count()).toBe(0);
        vines.lash(swing);
        vines.lash(thrust);
        vines.crack(hit, { seed: 1, isHeavy: false });
        vines.step();
        for (const kind of ['swung', 'thrown', 'cracked'] as const)
            expect(vines[kind]().strands).toBe(1);
        vines.run(0.6);
        expect(vines.count()).toBe(0);
    });

    it('are more of them in a heavy attack, each thinner than the last', () => {
        const vines = createVines();
        vines.lash({ ...swing, isHeavy: true });
        vines.step();
        expect(vines.swung().strands).toBe(3);
        const thick = vines.meshes[0]!.geometry.getAttribute('instance_begins').array;
        expect(thick[2]).toBeGreaterThan(thick[6]!);
        expect(thick[6]).toBeGreaterThan(thick[10]!);
    });

    it('are gone right after the swing, and a little later after a heavy one', () => {
        for (const [isHeavy, after] of [
            [false, 0.25],
            [true, 0.3],
        ] as const) {
            const vines = createVines();
            vines.lash({ ...swing, isHeavy });
            vines.run(SWEEP_SECONDS);
            expect(vines.count()).toBeGreaterThan(0);
            vines.run(after + FRAME);
            expect(vines.count()).toBe(0);
        }
    });

    it('run on until their tail is at their tip, without ever standing still or going back', () => {
        const vines = createVines();
        vines.lash(swing);
        vines.step();
        let before = vines.swung();
        expect(before.tail).toBe(0);
        for (vines.step(); vines.count() > 0; vines.step()) {
            const now = vines.swung();
            const moves = [now.tail - before.tail, now.head - before.head];
            expect(Math.min(...moves)).toBeGreaterThanOrEqual(0);
            expect(Math.max(...moves)).toBeGreaterThan(0.005);
            expect(now.head).toBeGreaterThanOrEqual(now.tail);
            before = now;
        }
        // Past the end of the attack, where all of it is below the ground.
        expect(before.tail).toBeGreaterThan(1);
        expect(before.head - before.tail).toBeLessThan(0.2);
    });

    it('move as fast at any frame rate', () => {
        const [slow, fast] = [30, 240].map((rate) => {
            const vines = createVines();
            vines.lash(swing);
            vines.run(0.2, 1 / rate);
            return vines.swung().tail;
        });
        expect(slow).toBeGreaterThan(0.1);
        expect(slow).toBeCloseTo(fast!, 1);
    });

    it('let their last leaves go as they leave, not before', () => {
        const vines = createVines();
        vines.lash(swing);
        const delays = vines.shed.mock.calls.map(([, , delay]) => delay);
        expect(delays.length).toBeGreaterThan(0);
        for (const delay of delays) {
            expect(delay).toBeGreaterThan(SWEEP_SECONDS / 2);
            expect(delay).toBeLessThan(0.5);
        }
    });

    it('stay few however quickly many attack, and all go after that', () => {
        const vines = createVines();
        let most = 0;
        // Four players, each with eight swings a second that hit six.
        for (let frame = 0; frame < 600; frame++) {
            if (frame % 2 === 0) vines.lash(swing);
            for (let index = 0; index < 3; index++)
                vines.crack(hit, { seed: frame + index, isHeavy: false });
            vines.step();
            if (frame === 60) most = vines.count();
            expect(vines.count()).toBeLessThanOrEqual(Math.max(most, 100));
        }
        vines.run(0.6);
        expect(vines.count()).toBe(0);
    });

    it('stay ahead of whoever dashes with their weapon, and end where the attack does', () => {
        const weapon: WeaponEnd = {
            ...{ tip: new THREE.Vector3(1.5, 1, 0), along: new THREE.Vector3(1, 0, 0) },
            ...{ length: 1, hand: 'mainHand' },
        };
        const vines = createVines(weapon);
        vines.lash({ ...thrust, radius: 5, isHeavy: true });
        const look = () => {
            const { place, tip, end } = vines.thrown();
            return { from: place[0]!, tip: tip[0]!, end: end[0]! };
        };
        vines.step();
        const first = look();
        // No further back than the hand, which is a metre behind the tip.
        expect(first.tip - first.from).toBeLessThanOrEqual(1);
        expect(first.end).toBeLessThanOrEqual(5);
        weapon.tip.x = 3.5;
        vines.step();
        const later = look();
        expect(later.from - first.from).toBeCloseTo(2);
        expect(later.end).toBeCloseTo(first.end);
    });

    it('wind around the shaft of a weapon that is only thrust', () => {
        const weapon: WeaponEnd = {
            ...{ tip: new THREE.Vector3(2.5, 1, 0), along: new THREE.Vector3(1, 0, 0) },
            ...{ length: 2, hand: 'mainHand' },
        };
        const vines = createVines(weapon);
        vines.lash(thrust);
        vines.step();
        const { place, tip } = vines.thrown();
        expect(tip[0]! - place[0]!).toBeGreaterThan(1);
    });

    it('stay on whoever is hit as they move, and where they were swung', () => {
        const vines = createVines();
        const follow = vines.crack(hit, { seed: 1, isHeavy: false });
        vines.lash({ ...swing, x: 5 });
        vines.step();
        const [before = 0] = vines.cracked().place;
        follow({ ...hit, position: { x: 3, y: 1 } });
        vines.step();
        const [after = 0, aside] = vines.cracked().place;
        expect(after - before).toBeCloseTo(1);
        expect(aside).toBeCloseTo(1);
        expect(vines.swung().place[0]).toBe(5);
    });

    it('cast shadows only while they are there', () => {
        const vines = createVines();
        const [vine, shadow] = vines.meshes;
        vines.lash(swing);
        vines.step();
        expect(shadow?.visible).toBe(true);
        expect(shadow?.geometry).toBe(vine?.geometry);
        vines.run(0.6);
        expect(shadow?.visible).toBe(false);
    });
});
