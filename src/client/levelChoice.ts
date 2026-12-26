import type { MenuTier } from './entityMenu.ts';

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
