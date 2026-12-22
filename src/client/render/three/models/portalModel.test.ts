import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { createPortalSheet } from './portalModel.ts';

/** How much space the sheet takes up after this long. */
function measureAfter(seconds: number): THREE.Vector3 {
    const { object, update } = createPortalSheet(0x6fe08a);
    // A game that has been running for a while.
    update(100);
    update(100 + seconds);
    object.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
}

it('opens from a slit to its full width', () => {
    const [slit, half, open] = [0, 0.4, 5].map((seconds) => measureAfter(seconds).x);
    expect(slit).toBeLessThan(0.1);
    expect(half).toBeGreaterThan(slit!);
    expect(half).toBeLessThan(open!);
    expect(open).toBeCloseTo(2.6);
});

it('stands on the floor and leans back', () => {
    const { object, update } = createPortalSheet(0x6fe08a);
    update(0);
    update(5);
    object.updateMatrixWorld(true);
    const { min, max } = new THREE.Box3().setFromObject(object);
    expect(min.y).toBeCloseTo(0);
    expect(max.z).toBeCloseTo(0);
    expect(min.z).toBeLessThan(-0.5);
});
