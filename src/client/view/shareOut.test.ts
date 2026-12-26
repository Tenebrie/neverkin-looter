import { expect, it } from 'vitest';
import type { DamageMix } from '../../sim/stats.ts';
import { shareOut } from './shareOut.ts';

const count = (types: readonly string[]) =>
    Object.fromEntries(
        [...new Set(types)].map((type) => [type, types.filter((one) => one === type).length]),
    );

it('gives each type the part of the shots that it has of the mix', () => {
    expect(count(shareOut({ fire: 2 / 3, static: 1 / 3 }, 3))).toEqual({ fire: 2, static: 1 });
    expect(count(shareOut({ fire: 0.5, cold: 0.3, static: 0.2 }, 10))).toEqual({
        ...{ fire: 5, cold: 3, static: 2 },
    });
});

it('always gives as many as there are shots, whatever the mix', () => {
    const mixes: DamageMix[] = [
        { fire: 1 },
        { fire: 0.1 + 0.2, cold: 0.7 },
        { fire: 1 / 3, cold: 1 / 3, static: 1 / 3 },
        { physical: 0.01, life: 0.99 },
    ];
    for (const mix of mixes)
        for (let shots = 0; shots <= 12; shots++) expect(shareOut(mix, shots)).toHaveLength(shots);
});

it('spreads the types over the fan rather than bunching them up', () => {
    expect(shareOut({ fire: 2 / 3, static: 1 / 3 }, 3)).toEqual(['fire', 'static', 'fire']);
    expect(shareOut({ fire: 0.5, static: 0.5 }, 4)).toEqual(['fire', 'static', 'fire', 'static']);
});

it('goes by the shares alone, not by the order they are listed in', () => {
    const [one, other] = [
        shareOut({ cold: 0.5, fire: 0.5 }, 5),
        shareOut({ fire: 0.5, cold: 0.5 }, 5),
    ];
    expect(one).toEqual(other);
    // The first in `DAMAGE_TYPES` gets the odd one.
    expect(count(one)).toEqual({ fire: 3, cold: 2 });
});

it('gives every shot to the only type there is', () => {
    expect(shareOut({ cold: 1 }, 4)).toEqual(['cold', 'cold', 'cold', 'cold']);
    expect(shareOut({ cold: 1, fire: 0 }, 2)).toEqual(['cold', 'cold']);
});

it('gives the shots to the largest shares if there are more types than shots', () => {
    const mix = { fire: 0.2, cold: 0.5, static: 0.3 };
    expect(shareOut(mix, 1)).toEqual(['cold']);
    expect(count(shareOut(mix, 2))).toEqual({ cold: 1, static: 1 });
});
