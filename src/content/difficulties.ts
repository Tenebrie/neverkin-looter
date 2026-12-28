import type { BuffDef, RiftDifficulty } from '../sim/api.ts';
import { TIER_ODDS } from '../sim/api.ts';

// How hard a rift can be besides its level. Another one is one more entry here.

/** A rift gets harder up to this level, evenly, and stays so from there on. */
const FULL_LEVEL = 10;

interface DifficultyDef extends RiftDifficulty {
    /** What the health and damage of everyone who lives there are multiplied by at `FULL_LEVEL`, on top of `riftborn`. */
    full: { health: number; damage: number };
}

/** From the easiest. The first is the usual one, which a rift has that doesn't say. */
export const difficulties = {
    normal: {
        name: 'Normal',
        text: 'For any gear that you find',
        full: { health: 1.8, damage: 1 },
        tierOdds: TIER_ODDS,
    },
    hard: {
        name: 'Hard',
        text: 'Expects a real build, and drops better affix tiers',
        full: { health: 3, damage: 1.4 },
        tierOdds: [25, 27, 23, 15, 10],
    },
} satisfies Record<string, DifficultyDef>;

export type DifficultyName = keyof typeof difficulties;
type DifficultyBuff = `${DifficultyName}Rift`;

const defs: Readonly<Record<string, DifficultyDef>> = difficulties;
const [USUAL = ''] = Object.keys(defs);
const toBuffName = (name: string) => `${name}Rift`;

/** How many times it multiplies by what one level adds. None at level 1, where nobody can build anything yet. */
const countSteps = (level: number): number => Math.min(level, FULL_LEVEL) - 1;
const perStep = (full: number): number => full ** (1 / (FULL_LEVEL - 1));

/** A buff for each, with a stack for each step, on everyone who lives in such a rift. */
export const difficultyBuffs = Object.fromEntries(
    Object.entries(defs).map(([name, { full }]): [string, BuffDef] => [
        toBuffName(name),
        {
            maxStacks: FULL_LEVEL - 1,
            healthFactor: perStep(full.health),
            damageDealt: perStep(full.damage),
            passesOn: true,
        },
    ]),
) as Record<DifficultyBuff, BuffDef>;

/** The buff of everyone who lives in a rift of this level. */
export const getDifficultyBuff = (
    level: number,
    name = USUAL,
): Readonly<Record<string, number>> => ({ [toBuffName(name)]: countSteps(level) });

/** What a difficulty multiplies by at a level. */
export function getDifficultyFactors(level: number, name = USUAL): DifficultyDef['full'] {
    const { health = 1, damage = 1 } = defs[name]?.full ?? {};
    const steps = countSteps(level);
    return { health: perStep(health) ** steps, damage: perStep(damage) ** steps };
}
