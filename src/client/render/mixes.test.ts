import { expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import { findMix, isMixName, listMixes, nameMix } from './mixes.ts';

const color = (main: number) => ({ hot: main, main, deep: main });
const [words, flame, bolt] = [color(1), color(2), color(3)];
const content = {
    damageTypes: {
        fire: { name: 'Fire', theme: words, vfx: { look: 'fire', theme: flame } },
        static: { name: 'Static', theme: words, vfx: { look: 'static' } },
        cold: { name: 'Cold', theme: words },
    },
    pairShapes: {
        fire: { static: { shape: 'static', theme: bolt, leaves: 'fire' }, cold: 'fire' },
        cold: { static: { shape: 'static', theme: bolt } },
    },
} as unknown as Content;

it('are those pairs that leave something else behind, which has its own colours', () => {
    const mixes = listMixes(content);
    expect(mixes).toEqual([{ strikes: 'static', leaves: 'fire', theme: flame }]);
    expect(mixes.map(nameMix)).toEqual(['static+fire']);
    expect(listMixes({})).toEqual([]);
});

it('need a look for both', () => {
    const pair = { shape: 'static', theme: bolt, leaves: 'cold' } as const;
    expect(findMix(content, pair)).toBeUndefined();
});

it('are told from a single look by their name', () => {
    expect(isMixName('static+fire')).toBe(true);
    expect(isMixName('static')).toBe(false);
});
