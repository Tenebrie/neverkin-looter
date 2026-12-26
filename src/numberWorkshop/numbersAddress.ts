import type { Build, EnemyCount } from './expectedCurve.ts';
import { BUILD_NAMES } from './expectedCurve.ts';
import type { FightDamage } from './measurements.ts';

// What the number workshop shows, which its address holds behind the `#`, so that a reload or a link leads
// back there.

export const STRETCHES = [
    'average',
    'bestFive',
    'bestSecond',
] as const satisfies readonly (keyof FightDamage)[];
export type Stretch = (typeof STRETCHES)[number];

export interface NumbersAddress {
    /** The class whose gear shows. */
    kind: string;
    build: Build;
    enemies: EnemyCount;
    /** Whether levels beyond the game of today show too. */
    beyond: boolean;
    stretch: Stretch;
    /** The level whose gear is listed. */
    gearLevel: number;
}

const pick = <T>(choices: readonly T[], wanted: string | null, usual: T): T =>
    choices.find((one) => String(one) === wanted) ?? usual;

/** Reads what follows the `#`. Whatever makes no sense is as it is at the start. */
export function parseNumbersAddress(hash: string, kinds: readonly string[]): NumbersAddress {
    const given = new URLSearchParams(hash.replace(/^#/, ''));
    return {
        kind: pick(kinds, given.get('kind'), kinds[0] ?? ''),
        build: pick(BUILD_NAMES, given.get('build'), 'hybrid'),
        enemies: pick([1, 5], given.get('enemies'), 1),
        beyond: given.get('beyond') === 'true',
        stretch: pick(STRETCHES, given.get('stretch'), 'average'),
        gearLevel: Number(given.get('gearLevel')) || 1,
    };
}

export const writeNumbersAddress = (address: NumbersAddress): string =>
    `#${new URLSearchParams(Object.entries(address).map(([name, value]) => [name, String(value)])).toString()}`;
