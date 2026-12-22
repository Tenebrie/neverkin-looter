import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { createPortalSheet } from './portalModel.ts';

const FOCUS = { x: 0, y: 0 };

it('tears open in place, without being stretched', () => {
    const { object, update } = createPortalSheet(0x6fe08a);
    const measureAt = (clock: number) => {
        update(clock, FOCUS);
        object.updateMatrixWorld(true);
        const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
        let open = 0;
        object.traverse((part) => (open = Math.max(open, Number(part.userData['open'] ?? 0))));
        return { open, width: size.x };
    };
    // A game that has been running for a while.
    const [start, half, end] = [100, 100.5, 105].map(measureAt);
    expect(start?.open).toBe(0);
    expect(half?.open).toBeGreaterThan(0.1);
    expect(half?.open).toBeLessThan(0.9);
    expect(end?.open).toBe(1);
    for (const at of [start, half, end]) expect(at?.width).toBeCloseTo(2.6);
});

it('stands on the floor and leans back', () => {
    const { object, update } = createPortalSheet(0x6fe08a);
    update(0, FOCUS);
    update(5, FOCUS);
    object.updateMatrixWorld(true);
    const { min, max } = new THREE.Box3().setFromObject(object);
    expect(min.y).toBeCloseTo(0);
    expect(max.z).toBeCloseTo(0);
    expect(min.z).toBeLessThan(-0.5);
});
