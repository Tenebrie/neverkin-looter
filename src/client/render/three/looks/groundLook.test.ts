import { describe, expect, it, vi } from 'vitest';
import type { EffectView, ElementLook } from '../../renderer.ts';
import { EFFECT_SECONDS } from '../../renderer.ts';
import type { Four } from '../instances.ts';
import type { Stage } from '../stage.ts';
import type { Looks } from './allLooks.ts';
import type { GroundLook } from './groundLook.ts';
import { touchGround } from './groundLook.ts';

const orange = { hot: 0xffffff, main: 0xff0000, deep: 0x400000 };
const blue = { hot: 0xffffff, main: 0x0000ff, deep: 0x000040 };

/** Fire has marks, cold has none yet, and plain light only those of slams. */
function setUp(own: Partial<EffectView>) {
    const lights: number[][] = [];
    const add = (_: Four, __: Four, tint: Four) => lights.push([...tint]);
    const stage = { clock: 0, floorLights: { add } } as unknown as Stage;
    const leaveFire = vi.fn<GroundLook['leave']>();
    const leavePlain = vi.fn<GroundLook['leave']>();
    const looks = {
        fire: { ground: { bright: 1, flicker: 0, leave: leaveFire } },
        cold: { ground: 'untouched' },
        plain: { ground: { bright: 0, flicker: 0, leave: leavePlain } },
    } as unknown as Looks;
    const effect = { theme: orange, ...own } as EffectView;
    const ground = touchGround(stage, looks, effect);
    ground.shine(0, 0, 2, 1);
    ground.leave('slam', { x: 0, y: 0, radius: 1, angle: 0, weight: 1, seed: 1 });
    return { lights, leaveFire, leavePlain, ground };
}
const over = (look: ElementLook) => ({ theme: blue, madeOf: { look, theme: orange } });

describe('the ground', () => {
    it('is lit and marked by what has a look for it', () => {
        const { lights, leaveFire } = setUp({ look: 'fire' });
        expect(lights).toHaveLength(1);
        expect(leaveFire).toHaveBeenCalledOnce();
    });

    it('stays as it is for a type that does nothing to it yet', () => {
        const { lights, leaveFire, leavePlain } = setUp({ look: 'cold' });
        expect(lights).toEqual([]);
        expect(leaveFire).not.toHaveBeenCalled();
        expect(leavePlain).not.toHaveBeenCalled();
    });

    it('is lit in the colours of an effect, and marked by what that is made of', () => {
        const { lights, leaveFire } = setUp(over('fire'));
        expect(lights).toEqual([[0, 0, 1, 0]]);
        expect(leaveFire.mock.calls[0]?.[0].theme).toBe(orange);
    });

    it('gives way under a slam, whatever that is made of', () => {
        expect(setUp({}).leavePlain).toHaveBeenCalledOnce();
        expect(setUp(over('cold')).leavePlain).toHaveBeenCalledOnce();
    });

    it('is dark again by the time that a short effect is over', () => {
        const { ground, lights } = setUp({ look: 'fire', style: 'impact' });
        const shine = ground.flare(0, 0, 2, 1);
        const { length: before } = lights;
        for (let i = 0; i < 15; i++) shine(EFFECT_SECONDS.impact / 10);
        expect(lights.length - before).toBeGreaterThan(3);
        expect(lights.length - before).toBeLessThan(10);
    });

    it('has no marks that are too faint to see', () => {
        const { ground, leaveFire } = setUp({ look: 'fire' });
        ground.leave('hit', { x: 0, y: 0, radius: 1, angle: 0, weight: 0.01, seed: 1 });
        expect(leaveFire).toHaveBeenCalledOnce();
    });

    it('hears how strong an attack is, which is as usual if nothing says', () => {
        const find = ({ leaveFire }: ReturnType<typeof setUp>) => leaveFire.mock.calls[0]?.[0];
        expect(find(setUp({ look: 'fire', strength: 3 }))?.strength).toBe(3);
        expect(find(setUp({ look: 'fire' }))?.strength).toBe(1);
    });
});
