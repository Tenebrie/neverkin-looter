import type { Content } from '../../sim/content.ts';
import type { DamageType, PairLook } from '../../sim/stats.ts';
import type { Theme } from '../../sim/theme.ts';
import type { ElementLook } from '../../sim/vfx.ts';

/** What strikes like one element and leaves behind what another does, by the names of both. */
export type MixName = `${ElementLook}+${ElementLook}`;
/** What an effect can look like. */
export type LookName = ElementLook | MixName;

/** One of them, which the renderer makes before anyone needs it. */
export interface Mix {
    strikes: ElementLook;
    leaves: ElementLook;
    /** The colours of what it leaves. What strikes has those of the effect. */
    theme: Theme;
}

export const nameMix = ({ strikes, leaves }: Pick<Mix, 'strikes' | 'leaves'>): MixName =>
    `${strikes}+${leaves}`;

export const isMixName = (name: LookName): name is MixName => name.includes('+');

/** That of a pair that leaves something else behind than it strikes with, see `PairLook`. */
export function findMix(
    { damageTypes }: Pick<Content, 'damageTypes'>,
    pair: PairLook,
): Mix | undefined {
    if (typeof pair !== 'object' || pair.leaves === undefined) return undefined;
    const strikes = damageTypes?.[pair.shape].vfx?.look;
    const left = damageTypes?.[pair.leaves];
    const leaves = left?.vfx?.look;
    return strikes && left && leaves
        ? { strikes, leaves, theme: left.vfx?.theme ?? left.theme }
        : undefined;
}

/** Every one that content asks for. */
export const listMixes = (content: Pick<Content, 'damageTypes' | 'pairShapes'>): Mix[] =>
    Object.values(content.pairShapes ?? {})
        .flatMap((others: Partial<Record<DamageType, PairLook>>) => Object.values(others))
        .flatMap((pair) => findMix(content, pair) ?? []);
