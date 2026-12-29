import { describe, expect, it } from 'vitest';
import { createAuraKeeper, getGlaze, MIDDLE } from './auras.ts';

const FRAME = 1 / 60;
const at = (x: number, id = 1) => ({ id, position: { x, y: 0 }, radius: 5, color: 0xffb060 });

describe('an aura', () => {
    it('comes and goes over a second, without a jump', () => {
        const keep = createAuraKeeper();
        const parts: number[] = [];
        for (let frame = 0; frame < 90; frame++) parts.push(keep([at(0)], FRAME)[0]?.part ?? 0);
        for (let frame = 0; frame < 90; frame++) parts.push(keep([], FRAME)[0]?.part ?? 0);
        expect(parts[29]).toBeCloseTo(0.5, 1);
        expect(parts[89]).toBe(1);
        expect(parts[119]).toBeCloseTo(0.5, 1);
        expect(parts.at(-1)).toBe(0);
        const steps = parts.map((part, index) => Math.abs(part - (parts[index - 1] ?? 0)));
        expect(Math.max(...steps)).toBeLessThan(0.03);
    });

    it('stays where it was while it goes', () => {
        const keep = createAuraKeeper();
        keep([at(3)], FRAME);
        keep([at(3)], 1);
        expect(keep([], 0.2)).toMatchObject([{ x: 3, radius: 5 }]);
    });

    it('follows softly, but is there at once after a leap to another place', () => {
        const keep = createAuraKeeper();
        keep([at(0)], FRAME);
        const [behind] = keep([at(1)], FRAME);
        expect(behind?.x).toBeGreaterThan(0);
        expect(behind?.x).toBeLessThan(0.5);
        expect(keep([at(40)], FRAME)).toMatchObject([{ x: 40 }]);
    });

    it('is one for each who has it', () => {
        const keep = createAuraKeeper();
        expect(keep([at(0, 1), at(4, 2)], FRAME).map(({ x }) => x)).toEqual([0, 4]);
    });
});

it('a warm glaze brightens and takes no blue away, so that nothing gets muddy', () => {
    const { x: red, y: green, z: blue } = getGlaze(0xffb060, MIDDLE.brighter, MIDDLE.leans);
    expect(red).toBeGreaterThan(green);
    expect(green).toBeGreaterThan(blue);
    expect(green).toBeGreaterThan(1);
    expect(blue).toBeGreaterThan(0.95);
    const { x, y, z } = getGlaze(0xffb060, 0, 0);
    expect([x, y, z]).toEqual([1, 1, 1]);
});
