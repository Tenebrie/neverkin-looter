import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { Stage } from '../stage.ts';
import type { HitView, Lash } from './elementLook.ts';
import { createVineLashes, MOST_VINES } from './vineLashes.ts';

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
        withered: read('state')[0] ?? 0,
        thick: read('begins')[2] ?? 0,
    };
}

function createVines() {
    const scene = new THREE.Scene();
    const layers: { flush(): void }[] = [];
    const stage = {
        ...{ scene, clock: 0, findSize: () => 1 },
        layer(added: { flush(): void }) {
            layers.push(added);
            return added;
        },
    };
    const lashes = createVineLashes(stage as unknown as Stage);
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
    return { ...lashes, ...kinds, meshes, step, run, count };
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
        vines.run(1.5);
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

    it('neither pop in or out nor come back to life as they wither', () => {
        const vines = createVines();
        vines.lash(swing);
        vines.step();
        let before = vines.swung().withered;
        expect(before).toBe(0);
        while (vines.count() > 0) {
            const { withered } = vines.swung();
            expect(withered).toBeGreaterThanOrEqual(before);
            expect(withered - before).toBeLessThan(0.05);
            before = withered;
            vines.step();
        }
        expect(before).toBeGreaterThan(0.95);
    });

    it('wither as fast at any frame rate', () => {
        const [slow, fast] = [30, 240].map((rate) => {
            const vines = createVines();
            vines.lash(swing);
            vines.run(0.7, 1 / rate);
            return vines.swung().withered;
        });
        expect(slow).toBeGreaterThan(0.2);
        expect(slow).toBeCloseTo(fast!, 1);
    });

    it('make room for the ones that come after them', () => {
        const lastsWith = (others: number) => {
            const vines = createVines();
            vines.lash(swing);
            vines.run(0.1);
            for (let index = 0; index < others; index++) vines.lash(swing);
            let seconds = 0;
            // Until the first is gone, which leaves the others.
            for (vines.step(); vines.swung().strands > others; vines.step()) seconds += FRAME;
            return seconds;
        };
        const [alone, few, many] = [0, 3, 20].map(lastsWith) as [number, number, number];
        expect(few).toBeLessThan(alone * 0.7);
        expect(many).toBeLessThan(few * 0.5);
    });

    it('all stay for as long as one alone if they begin together', () => {
        const vines = createVines();
        for (let index = 0; index < 12; index++) vines.crack(hit, { seed: index, isHeavy: false });
        vines.run(0.3);
        expect(vines.cracked().strands).toBe(12);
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
            most = Math.max(most, vines.count());
        }
        expect(most).toBeLessThanOrEqual(MOST_VINES);
        vines.run(1.5);
        expect(vines.count()).toBe(0);
    });

    it('are never more than fit, even if all begin at once', () => {
        const vines = createVines();
        for (let index = 0; index < 500; index++) vines.crack(hit, { seed: index, isHeavy: false });
        vines.step();
        expect(vines.cracked().strands).toBe(MOST_VINES);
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
        vines.run(1.5);
        expect(shadow?.visible).toBe(false);
    });
});
