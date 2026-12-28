import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { NewMark } from '../agingMarks.ts';
import { QUADS } from '../brokenFloor.ts';
import { createFloorNoise } from '../floorNoise.ts';
import { createLightMap, createLitArea } from '../lightMap.ts';
import type { Stage } from '../stage.ts';
import { createDents } from './dents.ts';
import type { Touch } from './groundLook.ts';

const FRAME = 1 / 60;

/** A floor without any paving, and what is drawn of the places where it is broken. */
function createFloor() {
    const scene = new THREE.Scene();
    const layers: { flush(): void }[] = [];
    let clock = 0;
    const stage = {
        scene,
        light: createLightMap(createLitArea({ x: 0, z: 0, width: 1, depth: 1 })),
        floorNoise: createFloorNoise(),
        getPaving: () => undefined,
        layer(added: { flush(): void }) {
            layers.push(added);
            return added;
        },
        get clock() {
            return clock;
        },
    } as unknown as Stage;
    const lay = createDents(stage);
    const cracks = scene.children
        .map((child) => (child as THREE.Mesh).geometry)
        .find((geometry) => geometry.hasAttribute('crackSpot'));
    if (!cracks) throw new Error('No cracks');
    return {
        lay: (own: Partial<NewMark>, how: Touch = 'slam') =>
            lay(
                {
                    ...{ x: 0, y: 0, radius: 2.5, angle: 0, weight: 1, strength: 4, seed: 1 },
                    theme: { hot: 0xffffff, main: 0xff8000, deep: 0x400000 },
                    ...own,
                },
                how,
            ),
        run(seconds: number) {
            for (let left = seconds; left > 0; left -= FRAME) {
                clock += FRAME;
                for (const layer of layers) layer.flush();
            }
        },
        /** How many places are drawn, of which there is always one, to prepare the shader. */
        countPlaces: () => cracks.drawRange.count / (QUADS * 6),
    };
}

describe('a floor', () => {
    it('is only scuffed by something light', () => {
        const floor = createFloor();
        for (const x of [0, 10, 20]) floor.lay({ x, weight: 0.4 });
        floor.run(0.2);
        expect(floor.countPlaces()).toBe(1);
    });

    it('breaks where it is hit hard, and is whole again after a while', () => {
        const floor = createFloor();
        for (const x of [0, 10, 20]) floor.lay({ x });
        floor.run(0.2);
        expect(floor.countPlaces()).toBe(3);
        floor.run(12);
        expect(floor.countPlaces()).toBe(1);
    });

    it('takes a few frames to break in many places at once', () => {
        const floor = createFloor();
        for (let x = 0; x < 200; x += 10) floor.lay({ x });
        floor.run(FRAME);
        expect(floor.countPlaces()).toBeLessThan(5);
        floor.run(0.3);
        expect(floor.countPlaces()).toBe(20);
    });

    it('never breaks under what goes off or hits someone above it, however strong that is', () => {
        const floor = createFloor();
        for (const x of [0, 10]) floor.lay({ x, weight: 1.6, strength: 50 }, 'burst');
        for (const x of [20, 30]) floor.lay({ x, weight: 1.6, strength: 50 }, 'hit');
        floor.run(0.2);
        expect(floor.countPlaces()).toBe(1);
    });

    it('stays broken for longer the stronger it was hit', () => {
        const [weak, strong] = [1, 4].map((strength) => {
            const floor = createFloor();
            for (const x of [0, 10]) floor.lay({ x, strength });
            floor.run(6);
            return floor.countPlaces();
        });
        expect([weak, strong]).toEqual([1, 2]);
    });
});
