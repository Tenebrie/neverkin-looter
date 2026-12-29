import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { expect, it } from 'vitest';
import type { PlacedLight } from './lightPool.ts';
import { createWindowLights } from './windowLights.ts';

const window = { width: 2, length: 4 };
const lamp: PlacedLight = { color: 0xffffff, intensity: 1, range: 5, x: 10, height: 1.5, z: 20 };

const show = (...lights: PlacedLight[]) => {
    const scene = new THREE.Scene();
    const windows = createWindowLights(scene, { strength: uniform(1) });
    windows.show(lights);
    return { scene, windows };
};
/** The middle of everything that lies on the floor. */
const findMiddle = (scene: THREE.Scene) =>
    new THREE.Box3().setFromObject(scene).getCenter(new THREE.Vector3());

it('lies on the floor in front of windows, whichever way they face', () => {
    const toFront = findMiddle(show({ ...lamp, window }).scene);
    expect(toFront.z).toBeGreaterThan(lamp.z + 1);
    expect(Math.abs(toFront.x - lamp.x)).toBeLessThan(1);
    const toRight = findMiddle(show({ ...lamp, window, turn: Math.PI / 2 }).scene);
    expect(toRight.x).toBeGreaterThan(lamp.x + 1);
    expect(Math.abs(toRight.z - lamp.z)).toBeLessThan(1);
});

it('is only there for windows, and takes the place of what was there', () => {
    expect(show(lamp).scene.children).toEqual([]);
    const { scene, windows } = show(lamp, { ...lamp, window });
    expect(scene.children).toHaveLength(1);
    windows.show([{ ...lamp, window }]);
    expect(scene.children).toHaveLength(1);
    windows.show([lamp]);
    expect(scene.children).toEqual([]);
});
