import type { AffixDef } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { toWords } from '../net/workshopChangeText.ts';

// Families are found by how they read, so that `Weather` is the game's `weather`, and `Last orders` its
// `lastOrders`. Everything that takes a family from the draft goes through `createFamilyFinder`.

const getKey = (family: string): string =>
    toWords(family)
        .normalize('NFKC')
        .replace(/[^\p{L}\p{N}]/gu, '') || family.trim();

/** What sets the family of an affix without one apart. Nobody can type it, as what is typed is trimmed. */
const OWN = ' ';

/** Whether an affix was given no family, and so is one of its own. */
export const isOwnFamily = (family: string): boolean => family.startsWith(OWN);

/**
 * Finds the family that a name stands for: one that reads like it, or a new one of that name. Without a
 * name, it is one that no other affix is in.
 */
export function createFamilyFinder({ affixes = {} }: Pick<Content, 'affixes'>) {
    const known = new Map<string, string>();
    const remember = (family: string): string => {
        const key = getKey(family);
        const found = known.get(key) ?? family.trim();
        known.set(key, found);
        return found;
    };
    for (const { family } of Object.values(affixes)) if (!isOwnFamily(family)) remember(family);
    return (family: string, id: string): string =>
        family.trim() === '' ? `${OWN}${id}` : remember(family);
}

export interface FamilyMembers {
    family: string;
    members: [id: string, affix: AffixDef][];
}

/** The family that a name stands for, with who is in it, if there is one. */
export function findFamily(
    { affixes = {} }: Pick<Content, 'affixes'>,
    name: string,
): FamilyMembers | undefined {
    const wanted = getKey(name);
    const members = Object.entries(affixes).filter(
        ([, { family }]) => wanted !== '' && !isOwnFamily(family) && getKey(family) === wanted,
    );
    const [first] = members;
    return first && { family: first[1].family, members };
}
