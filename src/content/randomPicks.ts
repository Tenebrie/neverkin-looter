import type { Rng } from '../sim/api.ts';
import { getNextFloat, getRandomInt } from '../sim/api.ts';

export const pick = <T>(rng: Rng, list: readonly [T, ...T[]]): T =>
    list[getRandomInt(rng, 0, list.length - 1)] ?? list[0];

export function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
    return list
        .map((item) => ({ item, order: getNextFloat(rng) }))
        .sort((a, b) => a.order - b.order)
        .map(({ item }) => item);
}
