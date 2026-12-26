import type * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { describeModel } from '../../../../../tests/support/monsterModel.ts';
import type { PlainActorModel } from '../../renderer.ts';
import { createBrowser } from './browserModel.ts';

const BROWSER: PlainActorModel = { name: 'browser', color: 0xe0d4c2, height: 1.95 };
const { count, measure } = describeModel(createBrowser, BROWSER, 0.45);

const width = ({ min, max }: THREE.Box3) => max.z - min.z;

describe('the Browser', () => {
    it('is low-poly, two meshes with one painted material', () => {
        const { triangles, meshes, materials } = count();
        expect(triangles).toBeLessThan(1400);
        expect([meshes, materials]).toEqual([2, 1]);
    });

    it('stands on its plate, about as tall as it says, awake or left alone', () => {
        for (const seconds of [0.2, 4]) {
            const box = measure(undefined, { seconds });
            expect(box.min.y).toBeGreaterThan(-0.05);
            expect(box.min.y).toBeLessThan(0.05);
            expect(box.max.y).toBeGreaterThan(BROWSER.height * 0.85);
            expect(box.max.y).toBeLessThan(BROWSER.height * 1.15);
        }
    });

    it('lifts both arms above its head before it lets go, and spreads them as it does', () => {
        const standing = measure();
        expect(measure({ name: 'throwAway', progress: -0.3 }).max.y).toBeGreaterThan(
            standing.max.y + 0.05,
        );
        expect(width(measure({ name: 'throwAway', progress: 0.4 }))).toBeGreaterThan(1.3);
    });

    it('is slimmer without its bags', () => {
        const [full, empty] = [measure(), measure(undefined, { state: 'emptied', seconds: 2 })];
        expect(width(empty)).toBeLessThan(width(full) - 0.2);
    });
});
