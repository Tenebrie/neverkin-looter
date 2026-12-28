import type { EntityDifficulty } from '../sim/entities.ts';
import type { MenuLevel, MenuTier } from './entityMenu.ts';

// Which one of the levels in all tiers is chosen. They are told apart by their `value`.

type Tiers = readonly MenuTier[];

const listOpen = (tiers: Tiers) =>
    tiers.flatMap(({ levels }) => levels).filter(({ isOpen }) => isOpen);

export const findLevel = (tiers: Tiers, value: number) =>
    listOpen(tiers).find((level) => level.value === value);

/** The open level that many steps from another, on into the next tier. The last one that way, if there are fewer. */
export function slideLevel(tiers: Tiers, from: number, by: number): number {
    const open = listOpen(tiers);
    const at = open.findIndex(({ value }) => value === from);
    return open[Math.max(0, Math.min(open.length - 1, at + by))]?.value ?? from;
}

/** The highest open level of a tier. Undefined if none is, or if there is no such tier. */
export const getHighestIn = (tiers: Tiers, index: number): number | undefined =>
    tiers[index]?.levels.findLast(({ isOpen }) => isOpen)?.value;

/** What to know about a level on the chosen difficulty. */
export const getNote = ({ note }: Pick<MenuLevel, 'note'>, difficulty = ''): string =>
    typeof note === 'string' ? note : (note[difficulty] ?? '');

type Difficulties = readonly Pick<EntityDifficulty, 'value'>[];

/** The difficulty to begin with: the last one that was chosen, if there is still such a one, or the usual one. */
export const startDifficulty = (all: Difficulties, last?: string): string | undefined =>
    (all.find(({ value }) => value === last) ?? all[0])?.value;

/** The one after another, and after the last the first again. */
export const getNextDifficulty = (all: Difficulties, from?: string): string | undefined =>
    all[(all.findIndex(({ value }) => value === from) + 1) % all.length]?.value;
