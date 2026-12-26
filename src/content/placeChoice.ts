import type { Rng } from '../sim/api.ts';
import { pick } from './randomPicks.ts';

const isFilled = <T>(list: readonly T[]): list is readonly [T, ...T[]] => list.length > 0;

/**
 * Where the next rift is: first in every place once, in any order, and then anywhere but where the last one was, unless
 * there is nowhere else. `seen` is every place that has been one, the latest last.
 */
export function choosePlace<Name extends string>(
    rng: Rng,
    places: readonly [Name, ...Name[]],
    seen: readonly string[],
): Name {
    const unseen = places.filter((name) => !seen.includes(name));
    const others = places.filter((name) => name !== seen.at(-1));
    return pick(rng, isFilled(unseen) ? unseen : isFilled(others) ? others : places);
}
