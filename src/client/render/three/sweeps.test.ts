import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { EffectView } from '../renderer.ts';
import type { Stage, WeaponEnd } from './stage.ts';
import { followWeapon, getPassed, SWEEP_SECONDS } from './sweeps.ts';

const theme = { hot: 0xffffff, main: 0xffffff, deep: 0x000000 };
const swing: EffectView = {
    ...{ id: 1, style: 'slash', theme, position: { x: 2, y: 1 }, user: 7 },
    ...{ facing: 0, radius: 4, arc: Math.PI / 2, progress: 0 },
};

/** Someone whose weapon ends this far away and this many degrees to their right. */
function setUp(at: { far: number; aside: number } | undefined, effect = swing) {
    const asked: (string | undefined)[] = [];
    const now = { ...at };
    const stage = {
        watchWeaponEnd: (hand?: WeaponEnd['hand']) => {
            asked.push(hand);
            return () => {
                const { far, aside } = now;
                if (far === undefined || aside === undefined) return undefined;
                const angle = (aside * Math.PI) / 180;
                const tip = new THREE.Vector3(
                    2 + Math.cos(angle) * far,
                    1.3,
                    1 + Math.sin(angle) * far,
                );
                return { tip };
            };
        },
    } as unknown as Stage;
    return { follow: followWeapon(stage, effect, 1), now, asked };
}

it('sweeps all of the arc in its time, and is on its way as it hits', () => {
    expect(getPassed(0)).toBeGreaterThan(0);
    expect(getPassed(0)).toBeLessThan(0.3);
    expect(getPassed(SWEEP_SECONDS)).toBeGreaterThanOrEqual(1);
    const steps = Array.from({ length: 20 }, (_, i) => getPassed((i / 19) * SWEEP_SECONDS));
    expect(steps.toSorted((a, b) => a - b)).toEqual(steps);
});

it('begins where the weapon ends, and goes no further back than that has got', () => {
    const { follow, now } = setUp({ far: 1.4, aside: 22.5 });
    const first = { ...follow(0) };
    expect(first.reach).toBeCloseTo(1.4);
    expect(first.height).toBeCloseTo(1.3);
    expect(first.passed).toBeCloseTo(0.75);
    // It stays where it was made, even if the hand is drawn back.
    Object.assign(now, { far: 0.8, aside: -40 });
    const later = follow(0.01);
    expect(later.reach).toBeCloseTo(1.4);
    expect(later.passed).toBeCloseTo(0.75);
});

it('goes by the hand that swings', () => {
    expect(setUp(undefined, { ...swing, isLeft: true }).asked).toEqual(['offHand']);
});

it('swings on without a weapon to follow, or once around with one', () => {
    expect(setUp(undefined).follow(0).passed).toBeCloseTo(getPassed(0));
    const around = { ...swing, arc: Math.PI * 2 };
    expect(setUp({ far: 1.4, aside: 170 }, around).follow(0).passed).toBeCloseTo(getPassed(0));
});
