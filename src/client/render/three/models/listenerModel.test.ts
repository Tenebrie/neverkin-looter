import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { Vec2 } from '../../../../sim/world.ts';
import type { BuildContext } from '../modelParts.ts';
import { DEPTH, listener, PATIENCE } from './listenerModel.ts';

const SPOT = { x: -3, y: 0 };
const AWAY = { x: 30, y: 0 };

function meet() {
    const { moving } = listener(
        {
            ...{ name: 'listener', color: 0x2f5a60 },
            waitsFor: { at: { x: -4, y: 0 }, width: 6, depth: 4 },
        },
        () => 0,
        {
            createMaterial: (color) => new THREE.MeshStandardNodeMaterial({ color }),
        } as BuildContext,
    );
    if (!moving) throw new Error('It never moves');
    const [body] = moving.object.children;
    let clock = 100;
    /** How high it is after somebody was somewhere for this long. */
    return (seconds: number, where: (passed: number) => Vec2) => {
        for (let passed = 0; passed < seconds; passed += 1 / 30)
            moving.update((clock += 1 / 30), where(passed));
        return body?.visible ? body.position.y : undefined;
    };
}

/** To and fro, without leaving. */
const stroll = (passed: number) => ({ x: -4 + Math.sin(passed * 2), y: 0 });

it('comes only for somebody who stays where they are for a while', () => {
    const spend = meet();
    expect(spend(PATIENCE + 10, () => AWAY)).toBeUndefined();
    expect(spend(PATIENCE + 10, stroll)).toBeUndefined();
    expect(spend(PATIENCE - 1, () => SPOT)).toBeUndefined();
    expect(spend(8, () => SPOT)).toBeCloseTo(DEPTH.face, 1);
});

it('ducks to its eyes while they walk about, and goes when they do', () => {
    const spend = meet();
    spend(PATIENCE + 8, () => SPOT);
    expect(spend(5, stroll)).toBeCloseTo(DEPTH.eyes, 1);
    expect(spend(5, () => AWAY)).toBeUndefined();
    // Coming back, they have to stay again.
    expect(spend(5, stroll)).toBeUndefined();
});
