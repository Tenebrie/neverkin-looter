import * as THREE from 'three/webgpu';
import { float, vec3 } from 'three/tsl';
import { expect, it } from 'vitest';
import type { createLayer } from './instances.ts';
import type { Stage } from './stage.ts';
import { createTrailRibbons } from './trailRibbons.ts';

type Layer = ReturnType<typeof createLayer>;
const LIFE = 0.8;

/** Lays a straight trail along x, from 1 metre of its way to 5, within 0.2 seconds. Looks at what shaders are told of it later. */
function layTrail(size?: number, late?: number) {
    let layer: Layer | undefined;
    const stage = {
        scene: new THREE.Scene(),
        clock: 0,
        layer: (added: Layer) => (layer = added),
    };
    const begin = createTrailRibbons(stage as unknown as Stage, {
        ...(late !== undefined && { late }),
        ...{ life: LIFE, uneven: 0, patches: 1, corners: 4, turns: false },
        half: () => float(0.1),
        drift: () => vec3(0, 0, 0),
        paint: () => ({ color: vec3(1, 1, 1), opacity: float(1) }),
    });
    const draw = begin({
        ...{ hot: [1, 1, 1, 0], main: [1, 1, 1, 0], seed: 1, edge: 3, range: 7 },
        ...(size !== undefined && { size }),
    });
    const show = (at?: Parameters<typeof draw>[0]) => {
        draw(at);
        layer!.flush();
    };
    for (let step = 0; step <= 10; step++) {
        stage.clock = step * 0.02;
        show({ at: [step * 0.4, 1, 0], place: 1 + step * 0.4 });
    }
    return (clock: number) => {
        stage.clock = clock;
        show();
        const { geometry, visible: isSeen } = layer!.mesh;
        const read = (name: string) => [
            ...geometry.getAttribute(`instance_${name}`).array.slice(0, 4),
        ];
        const [begins = 0, ends = 0, , charged = 0] = read('state');
        const [spent = 0, wide = 0] = [read('hot')[3], read('main')[3]];
        return { isSeen, begins, ends, charged, spent, wide, age: read('from')[3] ?? 0 };
    };
}

it('is as wide as it is told, and measures its way in its own size from where it begins', () => {
    expect(layTrail()(0.2)).toEqual(layTrail(1)(0.2));
    const [usual, small] = [layTrail()(0.2), layTrail(0.5)(0.2)];
    expect(usual).toMatchObject({ begins: 0, charged: 2, spent: 6, wide: 1 });
    expect(usual.ends).toBeCloseTo(4);
    expect(small).toMatchObject({ begins: 0, charged: 4, spent: 12, wide: 0.5 });
    expect(small.ends).toBeCloseTo(8);
});

it('goes sooner if it is small, all of it', () => {
    const [usual, small] = [layTrail(), layTrail(0.25)];
    expect(usual(0.3).age).toBeCloseTo(0.3);
    expect(small(0.3).age).toBeCloseTo(0.6);
    // What was laid last is as old as it gets after half of its usual life. Then nothing is left to draw.
    expect(small(0.2 + LIFE / 2 + 0.01).isSeen).toBe(false);
    expect(usual(0.2 + LIFE / 2 + 0.01).isSeen).toBe(true);
});

it('is kept for longer if it breaks out late, so that it can live out its time', () => {
    const over = 0.2 + LIFE + 0.05;
    expect(layTrail()(over).isSeen).toBe(false);
    expect(layTrail(1, 0.1)(over).isSeen).toBe(true);
});
